#!/usr/bin/env bash
# Starts the image as production does (read-write data directory, no debugger) and waits for it to answer.
# InfluxDB is not there: the service must still start, serve its documentation and read its token list.
set -euo pipefail
image="$1"
id=$(docker run -d --rm -e INFLUXDB_URL=http://127.0.0.1:9 -e INFLUXDB_TOKEN=smoke -e INFLUXDB_ORG=smoke -e INFLUXDB_BUCKET=smoke "$image")
trap 'docker stop -t 2 "$id" > /dev/null' EXIT
for path in /api-docs/ /api/tokens; do
  for attempt in $(seq 1 30); do
    if docker exec "$id" wget -q -O /dev/null "http://127.0.0.1:3002$path"; then echo "$path answers"; continue 2; fi
    sleep 1
  done
  echo "$path does not answer"; docker logs "$id" 2>&1 | tail -40; exit 1
done
