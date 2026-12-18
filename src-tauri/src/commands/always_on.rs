//! The always-on model the user picked in Settings > Models & Routing.
//!
//! Routing prefers that model for simple chat; this makes the preference a
//! pin in the graphics memory. While a pin is set, idle unload and every
//! `make_room` through `vram_room` leave the holder alone: the engine model is
//! not stopped when it is the pinned one, Ollama unloads every loaded model
//! except the pinned one, and LM Studio unloads every model except the pinned
//! one. Only an explicit "Unload all models" (`offload_local_models` with
//! `includePinned: true`) bypasses the pin.
//!
//! The pin is a holder plus the bare model id on that holder. The frontend
//! resolves it from the router's `alwaysOnModel` (lib/always-on-pin.ts) and
//! pushes it here with `set_always_on_model`.

use serde::{Deserialize, Serialize};

use crate::state::AppState;

pub const HOLDER_ENGINE: &str = "engine";
pub const HOLDER_OLLAMA: &str = "ollama";
pub const HOLDER_LMSTUDIO: &str = "lmstudio";

/// A persisted-in-memory only pin: bare model id and the holder it runs on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AlwaysOnPin {
    pub holder: String,
    pub model: String,
}

/// One comparable model key: lower-case, provider prefix dropped, `.gguf` and
/// Ollama's implicit `:latest` tag dropped. Two ids that name the same file
/// or Ollama model compare equal whichever spelling the backend reported.
pub(crate) fn model_key(raw: &str) -> String {
    let mut s = raw.trim().to_ascii_lowercase();
    if let Some((_, rest)) = s.split_once("::") {
        s = rest.trim().to_string();
    }
    if let Some(stem) = s.strip_suffix(".gguf") {
        s = stem.to_string();
    }
    if let Some(stem) = s.strip_suffix(":latest") {
        s = stem.to_string();
    }
    s.trim().to_string()
}

pub(crate) fn same_model(a: &str, b: &str) -> bool {
    let a = model_key(a);
    let b = model_key(b);
    !a.is_empty() && a == b
}

/// The canonical holder name, or `None` for one this app does not pin.
pub(crate) fn canonical_holder(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "engine" | "bundled-engine" | "bundled_engine" | "builtin" => Some(HOLDER_ENGINE),
        "ollama" => Some(HOLDER_OLLAMA),
        "lmstudio" | "lm studio" | "lm-studio" | "lm_studio" => Some(HOLDER_LMSTUDIO),
        _ => None,
    }
}

fn pin_guard(state: &AppState) -> std::sync::MutexGuard<'_, Option<AlwaysOnPin>> {
    state.always_on.lock().unwrap_or_else(|e| e.into_inner())
}

/// The pin currently stored in the app state, if any.
pub(crate) fn current_pin(state: &AppState) -> Option<AlwaysOnPin> {
    pin_guard(state).clone()
}

/// The bare model pinned for `holder` (canonical name), when there is one.
pub(crate) fn pinned_for(state: &AppState, holder: &str) -> Option<String> {
    let want = canonical_holder(holder)?;
    let pin = current_pin(state)?;
    if canonical_holder(&pin.holder) != Some(want) {
        return None;
    }
    let model = pin.model.trim().to_string();
    (!model.is_empty()).then_some(model)
}

pub(crate) fn pinned_engine_model(state: &AppState) -> Option<String> {
    pinned_for(state, HOLDER_ENGINE)
}

pub(crate) fn pinned_ollama_model(state: &AppState) -> Option<String> {
    pinned_for(state, HOLDER_OLLAMA)
}

pub(crate) fn pinned_lmstudio_model(state: &AppState) -> Option<String> {
    pinned_for(state, HOLDER_LMSTUDIO)
}

/// Is the engine's live model the pinned always-on model? The path is the
/// GGUF file the sidecar was started with; its picker id comes from the same
/// twin the proxy uses (`builtin_model_name_from_path`, split shards folded to
/// the base name), so a split GGUF's path still matches its picker id.
pub(crate) fn engine_model_is_pinned(state: &AppState, model_path: &str) -> bool {
    let Some(pin) = pinned_engine_model(state) else {
        return false;
    };
    let live = crate::commands::proxy::builtin_model_name_from_path(model_path);
    same_model(&pin, &live)
}

/// Set (or clear, with `None`) the pin from the frontend.
#[tauri::command]
pub fn set_always_on_model(
    state: tauri::State<'_, AppState>,
    pin: Option<AlwaysOnPin>,
) -> Result<serde_json::Value, String> {
    let cleaned = match pin {
        None => None,
        Some(p) => {
            let model = p.model.trim().to_string();
            if model.is_empty() {
                None
            } else {
                let holder = canonical_holder(&p.holder)
                    .ok_or_else(|| format!("unknown always-on holder: {}", p.holder))?;
                Some(AlwaysOnPin {
                    holder: holder.to_string(),
                    model,
                })
            }
        }
    };
    *pin_guard(&state) = cleaned.clone();
    Ok(serde_json::json!({ "ok": true, "pin": cleaned }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_keys_fold_prefix_case_gguf_and_latest() {
        assert_eq!(model_key("Ollama::Qwen2.5:1.5B:latest"), "qwen2.5:1.5b");
        assert_eq!(model_key("openai::Qwen3-8B.gguf"), "qwen3-8b");
        assert_eq!(model_key("openai:lms-1::qwen/qwen3-8b"), "qwen/qwen3-8b");
        assert_eq!(model_key("  qwen3-8b  "), "qwen3-8b");
    }

    #[test]
    fn same_model_matches_spellings_but_not_empty() {
        assert!(same_model("qwen3-8b", "openai::Qwen3-8B.gguf"));
        assert!(same_model("qwen2.5:1.5b", "qwen2.5:1.5b:latest"));
        assert!(!same_model("qwen3-8b", "qwen3-14b"));
        assert!(!same_model("", ""));
    }

    #[test]
    fn holders_are_canonicalised_and_unknown_ones_rejected() {
        assert_eq!(canonical_holder("Engine"), Some(HOLDER_ENGINE));
        assert_eq!(canonical_holder("bundled-engine"), Some(HOLDER_ENGINE));
        assert_eq!(canonical_holder("ollama"), Some(HOLDER_OLLAMA));
        assert_eq!(canonical_holder("LM Studio"), Some(HOLDER_LMSTUDIO));
        assert_eq!(canonical_holder("pny-cloud"), None);
    }
}
