# Project Omega — Engineering Logs (Canonical Seed)

## SSH Local Port Forwarding
Expose a remote service on your local machine through an encrypted SSH tunnel.
- `ssh -L 5432:localhost:5432 user@prod-db` -> Binds local port 5432 and forwards traffic through `prod-db` to its internal Postgres port.
- `ssh -N -f -L 8080:127.0.0.1:80 user@bastion` -> Runs the tunnel in the background without opening an interactive shell.

## systemd Service Lifecycle
Control long-running Linux daemons and inspect live crash logs cleanly.
- `systemctl status api.service` -> Checks active state, PID, memory usage, and recent log lines.
- `systemctl reload-or-restart api.service` -> Gracefully reloads config if supported, otherwise restarts the unit.
- `journalctl -u api.service -f -n 50` -> Streams the last 50 log lines and follows new output in real time.

## Docker Build Layer Cache
Order Dockerfile instructions from least-frequently changed to most-frequently changed to avoid slow rebuilds.
- `COPY pyproject.toml uv.lock ./` -> Copies dependency manifests first so the dependency layer stays cached when app code changes.
- `docker build --no-cache -t omega-api .` -> Forces every layer to rebuild from scratch when debugging stale cache issues.
