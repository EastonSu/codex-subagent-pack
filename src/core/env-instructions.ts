export function renderEnvInstructions(envKey: string): string {
  return `Next, set your API key:

macOS/Linux:
  export ${envKey}="sk-or-..."

Persist for zsh:
  echo 'export ${envKey}="sk-or-..."' >> ~/.zshrc
  source ~/.zshrc

fish:
  set -Ux ${envKey} "sk-or-..."

Windows PowerShell, current session:
  $env:${envKey}="sk-or-..."

Windows PowerShell, persist:
  setx ${envKey} "sk-or-..."`;
}
