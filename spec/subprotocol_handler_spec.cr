require "./spec_helper"

private def accepted_subprotocol(offered : String?)
  handler = SubprotocolHandler.new
  handler.next = HTTP::WebSocketHandler.new { |_ws, _ctx| }
  headers = HTTP::Headers{
    "Host"                  => "localhost",
    "Connection"            => "Upgrade",
    "Upgrade"               => "websocket",
    "Sec-WebSocket-Version" => "13",
    "Sec-WebSocket-Key"     => "dGhlIHNhbXBsZSBub25jZQ==",
  }
  headers["Sec-WebSocket-Protocol"] = offered if offered
  response = HTTP::Server::Response.new(IO::Memory.new)
  handler.call(HTTP::Server::Context.new(HTTP::Request.new("GET", "/", headers), response))
  response.status.should eq HTTP::Status::SWITCHING_PROTOCOLS
  response.headers["Sec-WebSocket-Protocol"]?
end

describe SubprotocolHandler do
  it "accepts amqp" do
    accepted_subprotocol("amqp").should eq "amqp"
  end

  it "accepts amqp among several offered subprotocols" do
    accepted_subprotocol("mqtt, amqp").should eq "amqp"
  end

  it "accepts no subprotocol when amqp isn't offered" do
    accepted_subprotocol("mqtt").should be_nil
  end

  it "accepts no subprotocol when none is offered" do
    accepted_subprotocol(nil).should be_nil
  end
end
