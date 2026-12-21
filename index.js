import express from "express";
import http from "http";
import { Server } from "socket.io";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => {
  res.json({ status: "ok", game: "Sultan Ludo" });
});

const rooms = new Map();

function createRoom(id) {
  return {
    id,
    players: [],
    started: false,
    turn: 0,
    dice: null
  };
}

function publicRoom(room) {
  return {
    id: room.id,
    players: room.players.map(p => ({
      id: p.id,
      name: p.name,
      color: p.color
    })),
    started: room.started,
    turn: room.turn,
    dice: room.dice
  };
}

io.on("connection", socket => {
  socket.on("createRoom", ({ name }, callback) => {
    const id = Math.random().toString(36).slice(2, 8).toUpperCase();
    const room = createRoom(id);

    room.players.push({
      id: socket.id,
      name: String(name || "بازیکن").slice(0, 20),
      color: "red"
    });

    rooms.set(id, room);
    socket.join(id);

    callback?.({ ok: true, room: publicRoom(room) });
  });

  socket.on("joinRoom", ({ roomId, name }, callback) => {
    const id = String(roomId || "").toUpperCase();
    const room = rooms.get(id);

    if (!room) {
      return callback?.({ ok: false, error: "اتاق پیدا نشد." });
    }

    if (room.started || room.players.length >= 4) {
      return callback?.({ ok: false, error: "اتاق ظرفیت ندارد." });
    }

    if (room.players.some(p => p.id === socket.id)) {
      return callback?.({ ok: false, error: "شما قبلاً وارد شده‌اید." });
    }

    const colors = ["red", "blue", "green", "yellow"];

    room.players.push({
      id: socket.id,
      name: String(name || "بازیکن").slice(0, 20),
      color: colors[room.players.length]
    });

    socket.join(id);
    io.to(id).emit("roomUpdate", publicRoom(room));

    callback?.({ ok: true, room: publicRoom(room) });
  });

  socket.on("startGame", ({ roomId }, callback) => {
    const room = rooms.get(String(roomId || "").toUpperCase());

    if (!room || room.players[0]?.id !== socket.id) {
      return callback?.({ ok: false, error: "فقط سازنده اتاق می‌تواند بازی را شروع کند." });
    }

    if (room.players.length < 2) {
      return callback?.({ ok: false, error: "حداقل دو بازیکن لازم است." });
    }

    room.started = true;
    room.turn = 0;
    room.dice = null;

    io.to(room.id).emit("gameStarted", publicRoom(room));
    callback?.({ ok: true });
  });

  socket.on("rollDice", ({ roomId }, callback) => {
    const room = rooms.get(String(roomId || "").toUpperCase());

    if (!room || !room.started) {
      return callback?.({ ok: false, error: "بازی شروع نشده است." });
    }

    if (room.players[room.turn]?.id !== socket.id) {
      return callback?.({ ok: false, error: "نوبت شما نیست." });
    }

    const value = Math.floor(Math.random() * 6) + 1;
    room.dice = value;

    io.to(room.id).emit("diceRolled", {
      playerId: socket.id,
      value
    });

    callback?.({ ok: true, value });
  });

  socket.on("finishTurn", ({ roomId }, callback) => {
    const room = rooms.get(String(roomId || "").toUpperCase());

    if (!room || !room.started || room.players[room.turn]?.id !== socket.id || room.dice === null) {
      return callback?.({ ok: false, error: "حرکت فعلی معتبر نیست." });
    }

    if (room.dice !== 6) {
      room.turn = (room.turn + 1) % room.players.length;
    }

    room.dice = null;

    io.to(room.id).emit("turnChanged", publicRoom(room));
    callback?.({ ok: true });
  });

  socket.on("disconnect", () => {
    for (const [id, room] of rooms) {
      const index = room.players.findIndex(p => p.id === socket.id);

      if (index !== -1) {
        room.players.splice(index, 1);

        if (room.players.length === 0) {
          rooms.delete(id);
        } else {
          room.turn = room.turn % room.players.length;
          io.to(id).emit("roomUpdate", publicRoom(room));
        }
      }
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`👑 Sultan Ludo server running on port ${PORT}`);
});
