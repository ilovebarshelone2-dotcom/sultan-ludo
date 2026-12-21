
const socket = io();

const $ = id => document.getElementById(id);

const nameInput = $("playerName");
const roomInput = $("roomCode");

let currentRoom = null;
let gameStarted = false;

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

if (tg?.initDataUnsafe?.user?.first_name) {
  nameInput.value = tg.initDataUnsafe.user.first_name;
}

function playerName() {
  return nameInput.value.trim() || "بازیکن";
}

function showRoom(room) {
  currentRoom = room;

  $("roomPanel").classList.remove("hidden");
  $("roomCodeText").textContent = room.id;
  $("roomStatus").textContent = room.started
    ? "بازی شروع شده است"
    : "منتظر بازیکنان...";

  $("players").innerHTML = "";

  room.players.forEach((player, index) => {
    const item = document.createElement("div");
    item.className = "player";
    item.textContent =
      `${index + 1}. ${player.name} ${player.id === socket.id ? "(شما)" : ""}`;

    $("players").appendChild(item);
  });

  $("startBtn").style.display =
    room.players[0]?.id === socket.id && !room.started
      ? "block"
      : "none";
}

$("createBtn").addEventListener("click", () => {
  socket.emit("createRoom", { name: playerName() }, result => {
    if (!result?.ok) {
      alert(result?.error || "ساخت اتاق ناموفق بود");
      return;
    }

    showRoom(result.room);
  });
});

$("joinBtn").addEventListener("click", () => {
  const roomId = roomInput.value.trim().toUpperCase();

  if (!roomId) {
    alert("کد اتاق را وارد کن");
    return;
  }

  socket.emit(
    "joinRoom",
    { roomId, name: playerName() },
    result => {
      if (!result?.ok) {
        alert(result?.error || "ورود ناموفق بود");
        return;
      }

      showRoom(result.room);
    }
  );
});

$("startBtn").addEventListener("click", () => {
  if (!currentRoom) return;

  socket.emit("startGame", { roomId: currentRoom.id }, result => {
    if (!result?.ok) {
      alert(result?.error || "شروع بازی ناموفق بود");
    }
  });
});

socket.on("roomUpdate", room => {
  showRoom(room);
});

socket.on("gameStarted", room => {
  gameStarted = true;
  showRoom(room);

  $("gamePanel").classList.remove("hidden");
  $("roomPanel").classList.add("hidden");

  updateTurn(room);
});

socket.on("diceRolled", data => {
  $("dice").textContent = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][data.value - 1];

  $("gameMessage").textContent =
    `عدد تاس: ${data.value}`;
});

socket.on("turnChanged", room => {
  showRoom(room);
  updateTurn(room);
  $("dice").textContent = "🎲";
});

function updateTurn(room) {
  const player = room.players[room.turn];

  if (!player) return;

  $("turnInfo").textContent =
    `نوبت: ${player.name}`;

  $("rollBtn").disabled = player.id !== socket.id;
  $("finishBtn").disabled = player.id !== socket.id;
}

$("rollBtn").addEventListener("click", () => {
  if (!currentRoom) return;

  socket.emit("rollDice", { roomId: currentRoom.id }, result => {
    if (!result?.ok) {
      alert(result?.error || "تاس انداخته نشد");
    }
  });
});

$("finishBtn").addEventListener("click", () => {
  if (!currentRoom) return;

  socket.emit("finishTurn", { roomId: currentRoom.id }, result => {
    if (!result?.ok) {
      alert(result?.error || "پایان نوبت ناموفق بود");
    }
  });
});

socket.on("connect", () => {
  console.log("Connected to Sultan Ludo server");
});

socket.on("disconnect", () => {
  $("gameMessage").textContent =
    "ارتباط قطع شد؛ در حال اتصال مجدد...";
});
