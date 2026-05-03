import type { GameResult, GameSnapshot, LobbyGameSummary, PlayerId, PlayerSeat } from "shared";

const playerColors = ["#216869", "#b9472b", "#7257a8", "#b58a1d"];

export function localSeatConnection(game: LobbyGameSummary, playerId: PlayerId) {
  const seat = game.playerSeats.find((candidate) => candidate.playerId === playerId);
  return seat ? `You are ${seat.connectionStatus}` : "No local seat";
}

export function finalResultText(result: GameResult | undefined, snapshot: GameSnapshot) {
  if (result?.completionReason === "forfeit") {
    const forfeited = snapshot.playerSeats.find((seat) => seat.playerId === result.forfeitedPlayerId);
    const winner = snapshot.playerSeats.find((seat) => seat.playerId === result.winnerPlayerId);
    return `${winner?.displayName ?? "Opponent"} wins by forfeit${forfeited ? ` after ${forfeited.displayName} gave up` : ""}.`;
  }

  const finalScores = result?.finalScores ?? snapshot.scores;
  const entries = Object.entries(finalScores);
  const maxScore = Math.max(...entries.map(([, score]) => score), 0);
  const winners = entries.filter(([, score]) => score === maxScore);

  if (result?.draw || winners.length !== 1) {
    return `Draw at ${maxScore}.`;
  }

  const winnerId = result?.winnerPlayerId ?? winners[0]?.[0];
  const winner = snapshot.playerSeats.find((seat) => seat.playerId === winnerId);

  return `${winner?.displayName ?? "Winner"} wins ${maxScore}.`;
}

export function playerColor(seat: PlayerSeat) {
  return playerColors[seat.seatIndex % playerColors.length];
}

export function initials(displayName: string) {
  return displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function shortId(id: string) {
  return id.slice(0, 8);
}
