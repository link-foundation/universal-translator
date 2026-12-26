local common_library = require("common_library")

local function open_listener()
    return common_library.tcp_listen("127.0.0.1", 0)
end

local function receive_message(stream, byte_count)
    return common_library.tcp_receive(stream, byte_count)
end

local function receive_request(stream)
    return receive_message(stream, 3)
end

local function disconnect(stream)
    common_library.tcp_close(stream)
end

local listener = open_listener()
local port = common_library.tcp_local_port(listener)
local client = common_library.tcp_connect("127.0.0.1", port)
local server = common_library.tcp_accept(listener)
common_library.tcp_send(client, "hé")
print(receive_request(server))
common_library.tcp_send(server, "okay")
print(common_library.tcp_receive(client, 4))
disconnect(server)
common_library.tcp_close(client)
common_library.tcp_close(listener)
