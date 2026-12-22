# WebSocket TCP Relay

WebSocket server that relay traffic to any TCP server. It also serves static files from `--webroot` directory.

## Installation

Debian/Ubuntu:

```bash
wget -qO- https://packagecloud.io/cloudamqp/websocket-tcp-relay/gpgkey | sudo gpg --dearmor -o /etc/apt/keyrings/cloudamqp-websocket-tcp-relay.gpg
echo "deb [signed-by=/etc/apt/keyrings/cloudamqp-websocket-tcp-relay.gpg] https://packagecloud.io/cloudamqp/websocket-tcp-relay/ubuntu/ $(lsb_release -cs) main" | sudo tee /etc/apt/sources.list.d/websocket-tcp-relay.list

sudo apt update
sudo apt install websocket-tcp-relay
```

Docker/Podman:

Docker images are published to [Docker Hub](https://hub.docker.com/r/cloudamqp/websocket-tcp-relay). Fetch and run the latest version with:

`docker run --rm -it -p 15670:15670 cloudamqp/websocket-tcp-relay --upstream tcp://container:5672`

## Usage

```
Usage: websocket-tcp-relay [arguments]
    -u URI, --upstream=URI           Upstream (eg. tcp://localhost:5672 or tls://127.0.0.1:5671)
    -b HOST, --bind=HOST             Address to bind to (default localhost)
    -p PORT, --port=PORT             Address to bind to (default 15670)
    --tls-cert=PATH                  TLS certificate + chain (default ./certs/fullchain.pem)
    --tls-key=PATH                   TLS certificate key (default ./certs/privkey.pem)
    -P, --proxy-protocol             If the upstream expects the PROXY protocol (default false)
    -w PATH, --webroot=PATH          Directory from which to serve static content (default ./webroot)
    -c PATH, --config=PATH           Config file
    -v, --version                    Display version number
    -h, --help                       Show this help
```

Example config file:

```ini
[main]
upstream = tcp://127.0.0.1:5672
bind = 127.0.0.1
port = 15670
proxy-protocol = false
webroot = /var/lib/wwwroot
tls-cert = /etc/ssl/certs/fullchain.pem
tls-key = /etc/ssl/private/privkey.pem
```

## Web-AMQP

The relay works with both AMQP 0-9-1 and AMQP 1.0 clients, as long as the upstream broker supports the protocol. The `amqp` WebSocket subprotocol is accepted when the client offers it.

With [amqp-client.js](https://github.com/cloudamqp/amqp-client.js) (AMQP 0-9-1):

```js
const client = new AMQPWebSocketClient("ws://localhost:15670/", "/", "guest", "guest")
const connection = await client.connect()
```

With [rhea](https://github.com/amqp/rhea) (AMQP 1.0):

```js
const ws = client.websocket_connect(WebSocket)
const connection = client.connect({
  connection_details: ws("ws://localhost:15670/", ["amqp"]),
  username: "guest",
  password: "guest",
})
```

## Tests

`crystal spec` runs the unit specs. The tests in `e2e` run the clients above through the relay to a real broker, and need Node.js 22 or later:

```bash
docker run -d -p 5672:5672 rabbitmq:4
shards build
cd e2e
npm ci
npm test
```

Set `UPSTREAM` to use another broker than `tcp://127.0.0.1:5672`. It must support both protocols and have the `guest` user.
