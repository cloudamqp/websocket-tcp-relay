require "http/server/handler"

# Accepts the "amqp" WebSocket subprotocol when the client offers it.
# Clients that offer a subprotocol close the connection if the server doesn't
# echo it, as required by the AMQP WebSocket binding:
# https://docs.oasis-open.org/amqp-bindmap/amqp-wsb/v1.0/amqp-wsb-v1.0.html
#
# HTTP::WebSocketHandler can do this itself, but only from Crystal 1.20.
class SubprotocolHandler
  include HTTP::Handler

  SUBPROTOCOL = "amqp"

  def call(context)
    if offered = context.request.headers["Sec-WebSocket-Protocol"]?
      if offered.split(',').any? { |p| p.strip == SUBPROTOCOL }
        context.response.headers["Sec-WebSocket-Protocol"] = SUBPROTOCOL
      end
    end
    call_next(context)
  end
end
