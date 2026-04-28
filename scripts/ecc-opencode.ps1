<#
.SYNOPSIS
  Launch OpenCode from the ECC repo with sane defaults (Windows).

.DESCRIPTION
  - Ensures cwd is repo root
  - Optional: apply Ollama profile before launch when -Ollama is passed
#>
param(
    [switch]$Ollama,
    [string]$Model = "qwen2.5-coder:7b"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

if ($Ollama) {
    $cfgPath = Join-Path $Root ".opencode\opencode.json"
    $cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json
    if ($cfg.model -notmatch '^ollama/') {
        node (Join-Path $Root "scripts\opencode-ollama-apply.js") apply --model $Model
    }
}

if (-not (Get-Command opencode -ErrorAction SilentlyContinue)) {
    Write-Host "OpenCode CLI not found. Install with: npm install -g opencode-ai" -ForegroundColor Yellow
    exit 1
}

opencode @args
