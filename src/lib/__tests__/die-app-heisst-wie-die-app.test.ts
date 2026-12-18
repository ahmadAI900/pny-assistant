/**
 * Was in den Tauri-Konfigurationen steht, entscheidet ueber die Identitaet des
 * ausgelieferten Programms: wie es heisst, wohin es installiert wird, welches
 * Datenprofil es liest, und ob es je ein Update bekommt.
 *
 * PNY Assistant ist ein privater Umbau auf Basis von PNY Assistant
 * (AGPL-3.0): eigener Produktname, eigene Kennung, eigene Datenordner, und der
 * Updater ist abgeschaltet, weil es keinen oeffentlichen Release-Kanal gibt.
 * Diese Datei haelt fest, was in den Tauri-Konfigurationen steht.
 *
 * Run: npx vitest run src/lib/__tests__/die-app-heisst-wie-die-app.test.ts
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const TAURI = resolve(__dirname, '../../../src-tauri')
const lies = (name: string) => JSON.parse(readFileSync(resolve(TAURI, name), 'utf8'))

const basis = lies('tauri.conf.json')
const windows = lies('tauri.windows.conf.json')
const linux = lies('tauri.linux.conf.json')
const macos = lies('tauri.macos.conf.json')

describe('wie das ausgelieferte Programm heisst', () => {
  it('nirgends steht Experiment', () => {
    // Der eine Griff, der alles andere nach sich zieht. Ein Name mit Suffix
    // heisst: eigener Programmordner, eigenes Datenprofil, eigene
    // Schluesselbund-Eintraege.
    for (const [wo, cfg] of [['basis', basis], ['windows', windows], ['linux', linux], ['macos', macos]] as const) {
      const text = JSON.stringify(cfg)
      expect(text, `${wo} traegt eine Experiment-Identitaet`).not.toMatch(/experiment/i)
    }
  })

  it('Windows und Linux installieren unter dem ausgeschriebenen Namen', () => {
    expect(windows.productName).toBe('PNY Assistant')
    expect(linux.productName).toBe('PNY Assistant')
  })

  it('der Mac nimmt den Namen der Basis, und das ist Absicht', () => {
    // macOS uebernimmt den Basisnamen, es steht also bewusst KEIN productName
    // in der Mac-Datei.
    expect(macos.productName).toBeUndefined()
    expect(basis.productName).toBe('PNY Assistant')
  })

  it('die Kennung ist die der App', () => {
    expect(basis.identifier).toBe('com.pny.assistant')
  })

  it('der Fenstertitel nennt die App', () => {
    expect(basis.app.windows[0].title).toBe('PNY Assistant')
    expect(windows.app.windows[0].title).toBe('PNY Assistant')
  })
})

describe('ob ein Update je ankommt', () => {
  it('der Updater ist fuer diesen privaten Bau abgeschaltet', () => {
    // PNY Assistant hat keinen oeffentlichen Release-Kanal: keine Endpunkte
    // heisst, die App fragt nirgends nach Updates, und der Bau braucht keinen
    // Signaturschluessel.
    const eps: unknown = basis.plugins?.updater?.endpoints
    expect(Array.isArray(eps) && eps.length === 0, 'Update-Endpunkt konfiguriert').toBe(true)
  })

  it('der oeffentliche Schluessel steht da, solange lib.rs das Plugin registriert', () => {
    // Ueberreinigen bricht die App beim START, nicht beim Kompilieren:
    // `tauri-plugin-updater` deklariert `pubkey` ohne serde-Default, ein
    // Deserialisierungsfehler wird ein hartes Err, und lib.rs beendet den
    // Aufbau mit expect(). Ohne pubkey startet die App also gar nicht mehr.
    const mainRs = readFileSync(resolve(TAURI, 'src/lib.rs'), 'utf8')
    if (mainRs.includes('tauri_plugin_updater::Builder::new().build()')) {
      expect(typeof basis.plugins?.updater?.pubkey).toBe('string')
      expect(basis.plugins.updater.pubkey.length).toBeGreaterThan(40)
    }
  })
})
