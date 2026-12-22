import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { once } from "node:events"
import { after, before, test } from "node:test"
import { AMQPWebSocketClient } from "@cloudamqp/amqp-client"
import rhea from "rhea"
import { startRelay } from "./relay.js"

// Larger than both the relay's read buffer and the broker's max frame size
const LARGE_BODY = randomBytes(1024 * 1024)

let relay
before(async () => { relay = await startRelay() })
after(() => relay?.stop())

// Declares a queue over AMQP 0-9-1, deleted when the test ends
async function setup(t) {
  const connection = await new AMQPWebSocketClient(relay.url, "/", "guest", "guest").connect()
  const channel = await connection.channel()
  await channel.confirmSelect()
  const queue = `relay-e2e-${randomUUID()}`
  await channel.queueDeclare(queue, { durable: true, autoDelete: false })
  t.after(async () => {
    await channel.queueDelete(queue)
    await connection.close()
  })
  return { channel, queue }
}

// Connects over AMQP 1.0 the way RabbitMQ documents it for browsers:
// https://www.rabbitmq.com/blog/2025/04/16/amqp-websocket
async function connectAmqp10(t) {
  const container = rhea.create_container()
  const connection = container.connect({
    connection_details: container.websocket_connect(WebSocket)(relay.url, ["amqp"]),
    username: "guest",
    password: "guest",
    reconnect: false,
  })
  t.after(() => connection.close())
  await Promise.race([
    once(connection, "connection_open"),
    once(connection, "disconnected").then(([ctx]) => {
      throw new Error("AMQP 1.0 connection failed", { cause: ctx.error })
    }),
  ])
  return connection
}

async function sendAmqp10(connection, queue, body) {
  const sender = connection.open_sender(`/queues/${queue}`)
  await once(sender, "sendable")
  const accepted = once(sender, "accepted")
  sender.send({ body: rhea.message.data_section(body) })
  await accepted
}

async function receiveAmqp10(connection, queue) {
  const receiver = connection.open_receiver(`/queues/${queue}`)
  const [{ message }] = await once(receiver, "message")
  return message.body.content
}

async function receiveAmqp091(channel, queue) {
  return new Promise((resolve, reject) => {
    channel.basicConsume(queue, { noAck: true }, msg => resolve(Buffer.from(msg.body))).catch(reject)
  })
}

for (const [size, body] of [["small", Buffer.from("hello")], ["large", LARGE_BODY]]) {
  test(`AMQP 0-9-1: publish and consume a ${size} message`, async t => {
    const { channel, queue } = await setup(t)
    await channel.basicPublish("", queue, body)
    assert.ok(body.equals(await receiveAmqp091(channel, queue)))
  })

  test(`AMQP 1.0: send and receive a ${size} message`, async t => {
    const { queue } = await setup(t)
    const connection = await connectAmqp10(t)
    await sendAmqp10(connection, queue, body)
    assert.ok(body.equals(await receiveAmqp10(connection, queue)))
  })
}

test("AMQP 0-9-1 and AMQP 1.0 clients exchange messages through the same relay", async t => {
  const { channel, queue } = await setup(t)
  const connection = await connectAmqp10(t)
  await sendAmqp10(connection, queue, Buffer.from("from 1.0"))
  assert.equal((await receiveAmqp091(channel, queue)).toString(), "from 1.0")

  const { channel: channel2, queue: queue2 } = await setup(t)
  await channel2.basicPublish("", queue2, "from 0-9-1")
  assert.equal((await receiveAmqp10(connection, queue2)).toString(), "from 0-9-1")
})
