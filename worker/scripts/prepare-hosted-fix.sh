#!/usr/bin/env bash
set -euo pipefail

if [[ "$PRAVAH_FIX_ENGINE" == ai ]]; then
  npm install --global @openai/codex@0.173.0-alpha.4.1
  probe() {
    codex sandbox linux -P :workspace -C "$RUNNER_TEMP" \
      -c sandbox_workspace_write.network_access=false -- /bin/true
  }
  if ! probe; then
    sudo apt-get update
    sudo apt-get install -y bubblewrap apparmor-profiles apparmor-utils
    profile=/etc/apparmor.d/bwrap-userns-restrict
    if [ ! -f "$profile" ]; then
      sudo install -m 0644 /usr/share/apparmor/extra-profiles/bwrap-userns-restrict "$profile"
    fi
    sudo apparmor_parser -r "$profile"
    probe
  fi
fi

store="$RUNNER_TEMP/pravah-pnpm-store"
pnpm --dir demo/chaicart install --store-dir "$store" --frozen-lockfile --ignore-scripts --ignore-pnpmfile
prisma_engines="$(node worker/scripts/fetch-demo-prisma-engines.mjs)"

# The public demo can have a different lockfile than the embedded fixture.
# Fetch only its lockfile into a standalone directory, without repo config or hooks.
[[ "$PRAVAH_DEMO_REPO" =~ ^[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+$ ]]
source_dir="$(mktemp -d)"
trap 'rm -rf -- "$source_dir"' EXIT
git clone --depth 1 --single-branch --no-checkout -- "https://github.com/$PRAVAH_DEMO_REPO.git" "$source_dir/clone"
git -C "$source_dir/clone" show HEAD:pnpm-lock.yaml > "$source_dir/pnpm-lock.yaml"
pnpm --dir "$source_dir" fetch --store-dir "$store" --frozen-lockfile --ignore-scripts --ignore-pnpmfile
echo "PRAVAH_PNPM_STORE_DIR=$store" >> "$GITHUB_ENV"
echo "PRAVAH_PRISMA_ENGINES_DIR=$prisma_engines" >> "$GITHUB_ENV"

if [[ "$PRAVAH_FIX_ENGINE" == deterministic ]]; then
  verifier="$RUNNER_TEMP/pravah-hosted-verifier"
  pnpm --config.inject-workspace-packages=true --filter @pravah/verifier --prod deploy --ignore-scripts "$verifier"
  image="$(node --input-type=module -e 'import { hostedVerifierImage } from "./packages/verifier/dist/index.js"; console.log(hostedVerifierImage)')"
  docker pull "$image"
  echo "PRAVAH_HOSTED_VERIFIER_PATH=$verifier" >> "$GITHUB_ENV"
fi
