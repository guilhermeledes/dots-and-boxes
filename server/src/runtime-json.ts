function parseJsonObject(payload: string): { ok: true; value: RuntimeSqlRow } | { ok: false; message: string } {
  if (!payload || payload.trim().length === 0) {
    return { ok: true, value: {} };
  }

  try {
    var parsed = JSON.parse(payload);
    if (!parsed || typeof parsed !== "object" || isArray(parsed)) {
      return { ok: false, message: "Payload must be a JSON object." };
    }

    return { ok: true, value: parsed as RuntimeSqlRow };
  } catch (error) {
    return { ok: false, message: "Payload must be valid JSON." };
  }
}

function stringifyJson(value: unknown): string {
  return JSON.stringify(value);
}

function rpcOk(value: RuntimeSqlRow): string {
  return stringifyJson(value);
}

function rpcLobbyError(code: string, message: string, gameId?: string): string {
  var response: RuntimeSqlRow = {
    ok: false,
    code: code,
    message: message
  };

  if (gameId) {
    response.gameId = gameId;
  }

  return stringifyJson(response);
}

function makeNakamaError(message: string, code: nkruntime.Codes): nkruntime.Error {
  return { message: message, code: code };
}

function messageDataToString(data: ArrayBuffer): string {
  var bytes = new Uint8Array(data);
  var output = "";

  for (var index = 0; index < bytes.length; index += 1) {
    output += String.fromCharCode(bytes[index]);
  }

  return output;
}

function sendServerMessage(
  dispatcher: nkruntime.MatchDispatcher,
  opcode: number,
  message: RuntimeSqlRow,
  presences?: nkruntime.Presence[] | null
): void {
  dispatcher.broadcastMessage(opcode, stringifyJson(message), presences ?? null, null, true);
}

function toIsoString(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    return value;
  }

  return String(value);
}

function optionalIsoString(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  return toIsoString(value);
}

function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }

  return Number(value);
}

function toBoolean(value: unknown): boolean {
  return value === true || value === "true";
}

function isArray(value: unknown): value is unknown[] {
  return Object.prototype.toString.call(value) === "[object Array]";
}

function errorToMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
