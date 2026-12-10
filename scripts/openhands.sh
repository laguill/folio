#!/usr/bin/env bash
set -euo pipefail

IMAGE="ghcr.io/openhands/agent-canvas:1.52.0"
NAME="openhands-canvas"
WORKSPACE="${OPENHANDS_WORKSPACE:-$HOME/openhands-projects}"
PORT="${OPENHANDS_PORT:-8000}"

usage() {
  cat <<'EOF'
Usage: scripts/openhands.sh <up|down|logs|status|shell>

  up      Start the Agent Canvas container (pulls the image if needed)
  down    Stop and remove the container, keep the state volume
  logs    Follow container logs
  status  Show container status
  shell   Open a shell inside the container

Environment:
  OPENHANDS_WORKSPACE  host folder mounted at /projects (default: ~/openhands-projects)
  OPENHANDS_PORT       host port bound to 127.0.0.1 (default: 8000)
EOF
}

case "${1:-}" in
  up)
    mkdir -p "$WORKSPACE"
    if ! podman image exists "$IMAGE"; then
      podman pull "$IMAGE"
    fi
    if podman container exists "$NAME"; then
      podman start "$NAME"
    else
      podman run -d --name "$NAME" --restart unless-stopped \
        -p "127.0.0.1:${PORT}:8000" \
        -e AGENT_CANVAS_ALLOW_LAN_SESSION_KEY=true \
        -v openhands-state:/home/openhands/.openhands \
        -v "${WORKSPACE}:/projects:Z" \
        "$IMAGE"
    fi
    printf 'Agent Canvas: http://127.0.0.1:%s/canvas\n' "$PORT"
    ;;
  down)
    podman rm -f "$NAME"
    ;;
  logs)
    podman logs -f "$NAME"
    ;;
  status)
    podman ps -a --filter "name=$NAME"
    ;;
  shell)
    podman exec -it "$NAME" bash
    ;;
  *)
    usage
    exit 1
    ;;
esac
