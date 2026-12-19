import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { defaultConfig, type AppConfig, type Profile } from "./types";

export function configPath(): string {
  if (process.env.UNIPERI_CONFIG) return process.env.UNIPERI_CONFIG;
  const base =
    process.platform === "win32"
      ? join(process.env.APPDATA ?? homedir(), "UniPeri")
      : join(homedir(), ".config", "uniperi");
  return join(base, "config.json");
}

export class ProfileStore {
  private config: AppConfig;
  constructor(private path: string = configPath()) {
    this.config = this.load();
  }

  private load(): AppConfig {
    try {
      if (existsSync(this.path)) {
        const raw = JSON.parse(readFileSync(this.path, "utf8"));
        return { ...defaultConfig(), ...raw };
      }
    } catch {
      // corrupted config -> fall back to defaults rather than crash
    }
    return defaultConfig();
  }

  get(): AppConfig {
    return structuredClone(this.config);
  }

  save(next: AppConfig): AppConfig {
    this.config = structuredClone(next);
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.config, null, 2));
    return this.get();
  }

  /** Which profile should be active for a foreground app name? */
  profileForApp(appName: string): Profile | null {
    if (!appName) return null;
    const lower = appName.toLowerCase();
    return (
      this.config.profiles.find(
        (p) => p.triggerApp && lower.includes(p.triggerApp.toLowerCase().replace(/\.exe$/, "")),
      ) ?? null
    );
  }
}
