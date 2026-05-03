import type { RuntimeJsonMap } from "./types";

export function parseJsonObject(payload: string): { ok: true; value: RuntimeJsonMap } | { ok: false; message: string } {
  if (!payload || payload.trim().length === 0) {
    return { ok: true, value: {} };
  }

  try {
    const parsed = JSON.parse(payload);
    if (!parsed || typeof parsed !== "object" || isArray(parsed)) {
      return { ok: false, message: "Payload must be a JSON object." };
    }

    return { ok: true, value: parsed as RuntimeJsonMap };
  } catch (error) {
    return { ok: false, message: "Payload must be valid JSON." };
  }
}

export function stringifyJson(value: unknown): string {
  return JSON.stringify(value);
}

export function rpcOk(value: RuntimeJsonMap): string {
  return stringifyJson(value);
}

export function rpcLobbyError(code: string, message: string, gameId?: string): string {
  const response: RuntimeJsonMap = {
    ok: false,
    code,
    message
  };

  if (gameId) {
    response.gameId = gameId;
  }

  return stringifyJson(response);
}

export function stringField(value: RuntimeJsonMap, field: string): string | null {
  const fieldValue = value[field];
  return typeof fieldValue === "string" && fieldValue.trim().length > 0 ? fieldValue.trim() : null;
}

export function makeNakamaError(message: string, code: nkruntime.Codes): nkruntime.Error {
  return { message, code };
}

export function messageDataToString(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let output = "";

  for (let index = 0; index < bytes.length; index += 1) {
    output += String.fromCharCode(bytes[index]);
  }

  return output;
}

export function sendServerMessage(
  dispatcher: nkruntime.MatchDispatcher,
  opcode: number,
  message: RuntimeJsonMap,
  presences?: nkruntime.Presence[] | null
): void {
  dispatcher.broadcastMessage(opcode, stringifyJson(message), presences ?? null, null, true);
}

export function toIsoString(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    return value;
  }

  return String(value);
}

export function optionalIsoString(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  return toIsoString(value);
}

export function toNumber(value: unknown): number {
  if (typeof value === "number") {
    return value;
  }

  return Number(value);
}

export function toBoolean(value: unknown): boolean {
  return value === true || value === "true";
}

export function isArray(value: unknown): value is unknown[] {
  return Object.prototype.toString.call(value) === "[object Array]";
}

export function errorToMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}
