// Run the installed copy locally. Never execute files from the fetched repository.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, appendFileSync, statSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const origin = "https://github.com/ABHI02G/ABHI02G.git";
const target = ".github/tryhackme/card.png";
const opts = { windowsHide: true, timeout: 90000, encoding: "utf8" };
function log(message) {
  if (existsSync("sync.log") && statSync("sync.log").size > 128000) writeFileSync("sync.log", "");
  appendFileSync("sync.log", new Date().toISOString() + " " + message + "\n");
  console.log(message);
}
function findGit() {
  try {
    execFileSync("git.exe", ["--version"], opts);
    return "git.exe";
  } catch {
    // The Codex desktop app may provide Git instead of a system-wide installation.
    const ps = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const root = execFileSync(ps, ["-NoProfile", "-NonInteractive", "-Command",
      "Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1 -ExpandProperty InstallLocation"], opts).trim();
    const exe = join(root, "dependencies", "native", "git", "cmd", "git.exe");
    assert.ok(root && existsSync(exe), "Git unavailable");
    return exe;
  }
}
async function refresh() {
  const { stats } = await import("./capture.mjs");
  const exe = findGit();
  const dir = mkdtempSync(join(tmpdir(), "abhi02g-card-"));
  const git = (...args) => execFileSync(exe, args, {
    ...opts, cwd: dir, env: { ...process.env, GCM_INTERACTIVE: "never", GIT_TERMINAL_PROMPT: "0" },
  }).trim();
  try {
    git("init", "--bare", "--quiet");
    git("fetch", "--quiet", "--no-tags", "--depth=1", origin, "refs/heads/main");
    const base = git("rev-parse", "FETCH_HEAD");
    const old = git("rev-parse", "--verify", base + ":" + target);
    // The avatar is animated. A different frame alone is not a stats update.
    const state = hash => JSON.stringify({ stats, hash });
    if (existsSync("published.json") && readFileSync("published.json", "utf8") === state(old)) {
      return log("Verified. Stats unchanged.");
    }
    const blob = git("hash-object", "-w", "--", join(process.cwd(), "card.png"));
    if (blob === old) {
      writeFileSync("published.json", state(old));
      return log("Verified. No change.");
    }
    git("read-tree", base);
    git("update-index", "--cacheinfo", "100644," + blob + "," + target);
    const tree = git("write-tree");
    assert.equal(git("diff-tree", "--no-commit-id", "--name-only", "-r", base, tree), target);
    if (process.argv.includes("--check")) return log("Verified. New badge ready, check only.");
    const revision = git("-c", "user.name=ABHI02G badge sync", "-c", "user.email=badge@abhi02g.invalid",
      "commit-tree", tree, "-p", base, "-m", "Sync public TryHackMe card");
    // A concurrent update to main rejects this push. Never force or rewrite history.
    git("push", "--quiet", origin, revision + ":refs/heads/main");
    writeFileSync("published.json", state(blob));
    log("Sent updated card " + revision.slice(0, 10));
  } finally {
    assert.ok(dir.startsWith(join(tmpdir(), "abhi02g-card-")));
    rmSync(dir, { recursive: true, force: true });
  }
}
try {
  await refresh();
} catch (err) {
  log("Update failed, keeping the last published card. " + err.message.split("\n")[0].slice(0, 130));
  process.exitCode = 1;
}
