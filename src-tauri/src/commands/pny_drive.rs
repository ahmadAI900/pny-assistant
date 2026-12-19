//! PNYdive: our DeskDive fork (`vendor/pny-dive`) as a child process.
//!
//! The full experience - HUD, capture, safety gates, the model loop - lives in
//! that binary. The app owns the process: the PNYdive screen starts and stops
//! it, and it dies with the app (the Windows kill-on-close job, and
//! `shutdown_subprocesses` on the normal quit path).

use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};

use tauri::{AppHandle, Manager, State};

use crate::state::AppState;

/// The file Tauri produces from `externalBin: ["bin/pny-drive"]`.
pub(crate) fn binary_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "pny-drive.exe"
    } else {
        "pny-drive"
    }
}

/// Where the binary is: next to the app when bundled, else the dev-time
/// `src-tauri/bin/pny-drive-<triple>[.exe]` that `npm run build:pnydive` stages.
pub(crate) fn binary_path() -> Result<PathBuf, String> {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let bundled = dir.join(binary_name());
            if bundled.is_file() {
                return Ok(bundled);
            }
        }
    }
    let dev = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("bin")
        .join(format!(
            "pny-drive-{}{}",
            crate::commands::engine::host_target_triple(),
            if cfg!(target_os = "windows") {
                ".exe"
            } else {
                ""
            },
        ));
    if dev.is_file() {
        return Ok(dev);
    }
    Err(
        "PNYdive is not part of this build (the pny-drive binary is missing). \
         Run `npm run build:pnydive`, then build the app again."
            .into(),
    )
}

/// Which brain the session talks to. `local` is Ollama on this machine;
/// `openrouter` and `opencode` are hosted gateways, whose keys stay in the OS
/// vault.
pub(crate) fn provider_of(raw: &str) -> &'static str {
    match raw.trim().to_lowercase().as_str() {
        "openrouter" => "openrouter",
        "opencode" => "opencode",
        _ => "local",
    }
}

/// The fixed OpenAI-compatible address of a hosted brain.
pub(crate) fn hosted_endpoint(provider: &str) -> Option<&'static str> {
    match provider_of(provider) {
        "openrouter" => Some("https://openrouter.ai/api/v1"),
        "opencode" => Some("https://opencode.ai/zen/v1"),
        _ => None,
    }
}

/// The routing the child starts with, as the TOML file it is given.
///
/// `openai-compat` is the adapter that sends screenshots as images; the
/// Ollama-native adapter does not (and Ollama answered a second image turn
/// with HTTP 500 on 2026-12-19). The key of a hosted provider comes from the
/// environment, never from this file.
pub(crate) fn config_toml(provider: &str, model: &str, endpoint: &str) -> Result<String, String> {
    fn clean(s: &str) -> bool {
        !s.contains('"') && !s.contains('\n') && !s.contains('\r')
    }
    let model = model.trim();
    let hosted = hosted_endpoint(provider);
    let endpoint = match hosted {
        Some(fixed) => fixed,
        None => endpoint.trim().trim_end_matches('/'),
    };
    if model.is_empty() || !clean(model) {
        return Err("The model name is empty or has an unsupported character.".into());
    }
    if !(endpoint.starts_with("http://") || endpoint.starts_with("https://")) || !clean(endpoint) {
        return Err("The model address must be an http or https URL.".into());
    }
    let key = if hosted.is_some() {
        "api_key_env = \"PNYDIVE_API_KEY\"\n"
    } else {
        ""
    };
    // Local runs use Ollama's native API: it is the only one that can switch a
    // thinking model's reasoning off, and Qwen3-VL answered a tool call
    // correctly with it (measured 2026-12-19). The native API lives at the
    // root, not under /v1, so the OpenAI-style address the user typed is
    // shortened for it. The grounder stays on the OpenAI protocol.
    let (local_adapter, native_base) = if hosted.is_some() {
        ("openai-compat", endpoint)
    } else {
        ("ollama", endpoint.strip_suffix("/v1").unwrap_or(endpoint))
    };
    Ok(format!(
        r#"[routing]
speech = "disabled"
brain = "local"
motor = "direct"
verify = "os"

[profiles.local]
adapter = "{local_adapter}"
model = "{model}"
endpoint = "{native_base}"
{key}
[profiles.grounder]
adapter = "openai-grounding"
model = "{model}"
endpoint = "{endpoint}"
{key}"#
    ))
}

/// The name a person reads for a hosted brain.
pub(crate) fn provider_label(provider: &str) -> &'static str {
    match provider_of(provider) {
        "openrouter" => "OpenRouter",
        "opencode" => "OpenCode Zen",
        _ => "local",
    }
}

/// The running child, with its stdin kept open: `run` reads commands from it,
/// and a closed stdin ends the session.
pub struct PnyDiveChild {
    pub child: Child,
    _stdin: ChildStdin,
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PnyDiveStatus {
    pub running: bool,
    pub pid: Option<u32>,
}

/// The status of the slot, reaping a child that has ended in the meantime.
fn status_of(slot: &mut Option<PnyDiveChild>) -> PnyDiveStatus {
    if let Some(running) = slot.as_mut() {
        match running.child.try_wait() {
            Ok(None) => {
                return PnyDiveStatus {
                    running: true,
                    pid: Some(running.child.id()),
                }
            }
            _ => {
                if let Some(mut ended) = slot.take() {
                    let _ = ended.child.wait();
                }
            }
        }
    }
    PnyDiveStatus {
        running: false,
        pid: None,
    }
}

#[tauri::command]
pub fn pny_dive_status(state: State<'_, AppState>) -> PnyDiveStatus {
    let mut slot = state.pny_dive.lock().unwrap_or_else(|e| e.into_inner());
    status_of(&mut slot)
}

#[tauri::command]
pub fn pny_dive_start(
    app: AppHandle,
    state: State<'_, AppState>,
    provider: String,
    model: String,
    endpoint: String,
    api_key: Option<String>,
) -> Result<PnyDiveStatus, String> {
    let provider = provider_of(&provider);
    let config = config_toml(provider, &model, &endpoint)?;
    let hosted = hosted_endpoint(provider);
    // A hosted key comes from the provider store in the webview (it knows
    // which slot or entry holds it - entry vault names are dynamic) and goes
    // to the child as an environment variable, never into the file or a log.
    let key = match hosted {
        Some(_) => api_key
            .map(|k| k.trim().to_string())
            .filter(|k| !k.is_empty())
            .ok_or_else(|| {
                format!(
                    "No {} key is saved. Add one in Settings > Providers.",
                    provider_label(provider)
                )
            })?,
        None => String::new(),
    };
    let binary = binary_path()?;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("No app data folder: {e}"))?
        .join("pnydive");
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
    let config_path = dir.join("config.toml");
    std::fs::write(&config_path, config)
        .map_err(|e| format!("Could not write the PNYdive config: {e}"))?;

    let mut slot = state.pny_dive.lock().unwrap_or_else(|e| e.into_inner());
    let status = status_of(&mut slot);
    if status.running {
        return Ok(status);
    }

    let log = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("pnydive.log"))
        .map_err(|e| format!("Could not open the PNYdive log: {e}"))?;
    let log_err = log.try_clone().map_err(|e| e.to_string())?;

    let mut cmd = Command::new(&binary);
    cmd.arg("run")
        .arg("--config")
        .arg(&config_path)
        .current_dir(&dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::from(log))
        .stderr(Stdio::from(log_err));
    if hosted.is_some() {
        cmd.env("PNYDIVE_API_KEY", key);
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("PNYdive did not start: {e}"))?;
    #[cfg(target_os = "windows")]
    crate::commands::process::assign_pid_to_kill_on_close_job(child.id());
    let stdin = match child.stdin.take() {
        Some(stdin) => stdin,
        None => {
            let _ = child.kill();
            return Err("PNYdive did not start: no input pipe.".into());
        }
    };
    let pid = child.id();
    *slot = Some(PnyDiveChild {
        child,
        _stdin: stdin,
    });
    Ok(PnyDiveStatus {
        running: true,
        pid: Some(pid),
    })
}

#[tauri::command]
pub fn pny_dive_stop(state: State<'_, AppState>) -> PnyDiveStatus {
    let mut slot = state.pny_dive.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(mut running) = slot.take() {
        let _ = running.child.kill();
        let _ = running.child.wait();
    }
    PnyDiveStatus {
        running: false,
        pid: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_config_names_the_model_and_the_address() {
        let text = config_toml("local", "qwen3-vl:8b", "http://127.0.0.1:11434/v1/").unwrap();
        // The brain speaks Ollama's native API (thinking off), at the root.
        assert!(text.contains("adapter = \"ollama\""));
        assert!(text.contains("model = \"qwen3-vl:8b\""));
        assert!(text.contains("endpoint = \"http://127.0.0.1:11434\""));
        assert!(text.contains("speech = \"disabled\""));
        assert!(!text.contains("api_key_env"));
        // The unused grounder keeps the OpenAI-style address.
        assert!(text.contains("adapter = \"openai-grounding\""));
        assert!(text.contains("endpoint = \"http://127.0.0.1:11434/v1\""));
    }

    #[test]
    fn openrouter_gets_its_fixed_address_and_an_environment_key() {
        let text =
            config_toml("openrouter", "qwen/qwen3-vl-8b-instruct", "http://ignored").unwrap();
        assert!(text.contains("endpoint = \"https://openrouter.ai/api/v1\""));
        assert!(text.contains("api_key_env = \"PNYDIVE_API_KEY\""));
        assert!(!text.contains("ignored"));
    }

    #[test]
    fn opencode_gets_its_fixed_address_and_an_environment_key() {
        let text = config_toml("opencode", "nemotron-3.5-super-vl-free", "http://ignored").unwrap();
        assert!(text.contains("endpoint = \"https://opencode.ai/zen/v1\""));
        assert!(text.contains("api_key_env = \"PNYDIVE_API_KEY\""));
        assert!(!text.contains("ignored"));
        assert_eq!(provider_label("opencode"), "OpenCode Zen");
    }

    #[test]
    fn a_quote_or_a_bad_address_is_refused() {
        assert!(config_toml("local", "m\"odel", "http://127.0.0.1:11434/v1").is_err());
        assert!(config_toml("local", "", "http://127.0.0.1:11434/v1").is_err());
        assert!(config_toml("local", "model", "ftp://127.0.0.1/v1").is_err());
        assert!(config_toml("local", "model", "http://127.0.0.1:11434/v1\nx").is_err());
    }
}
