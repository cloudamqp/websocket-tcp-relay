import { spawn } from "node:child_process"
import { once } from "node:events"
import { createServer } from "node:net"
import { fileURLToPath } from "node:url"

const BIN = fileURLToPath(new URL("../bin/websocket-tcp-relay", import.meta.url))
const UPSTREAM = process.env.UPSTREAM ?? "tcp://127.0.0.1:5672"

async function freePort() {
  const server = createServer().listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address()
  server.close()
  await once(server, "close")
  return port
}

// Starts a relay in front of the broker
export async function startRelay() {
  const port = await freePort()
  const child = spawn(BIN, [`--upstream=${UPSTREAM}`, "--bind=127.0.0.1", `--port=${port}`], {
    stdio: ["ignore", "pipe", "inherit"],
  })
  await new Promise((resolve, reject) => {
    child.once("error", reject)
    child.once("exit", code => reject(new Error(`relay exited with ${code}`)))
    child.stdout.on("data", data => {
      if (data.includes("Listening:")) resolve()
    })
  })
  return { url: `ws://127.0.0.1:${port}/`, stop: () => child.kill() }
}
