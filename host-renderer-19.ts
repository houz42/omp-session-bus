import { stripVTControlCharacters } from "node:util";
import { jsx } from "@oh-my-pi/pi-tui/jsx-runtime";
import { senderLabel } from "./sender-display.ts";
import { outgoingView, type BusRenderResult } from "./outgoing-view.ts";

type Args = Record<string, unknown>;

function clean(text: string): string {
  return stripVTControlCharacters(text)
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, "");
}

function card(
  title: string,
  body: string,
  tone: string,
  expanded: boolean,
  error?: string,
) {
  const rows = clean(body).split("\n");
  const shown = expanded ? rows : rows.slice(0, 1);
  const hidden = rows.length - shown.length;
  const children = [jsx("text", { spans: [{ t: clean(title), s: tone }] })];
  if (body)
    for (const text of shown)
      children.push(jsx("text", { spans: [{ t: text, s: "dim" }] }));
  if (hidden)
    children.push(
      jsx("text", { spans: [{ t: `… +${hidden} lines`, s: "dim" }] }),
    );
  if (error)
    children.push(
      jsx("text", {
        spans: [
          {
            t: expanded ? clean(error) : clean(error).split("\n", 1)[0],
            s: "error",
          },
        ],
      }),
    );
  return jsx("col", { children });
}

function isExpanded(options: unknown): options is { expanded: true } {
  return (
    !!options &&
    typeof options === "object" &&
    "expanded" in options &&
    options.expanded === true
  );
}

function replyCard(value: unknown, expanded: boolean) {
  if (!value || typeof value !== "object") return undefined;
  const { from, body, senderTitle } = value as Partial<Record<string, unknown>>;
  if (typeof from !== "string" || typeof body !== "string") return undefined;
  const label = senderLabel({
    from,
    senderTitle: typeof senderTitle === "string" ? senderTitle : undefined,
  });
  return card(`IRC ← ${label}`, body, "accent", expanded);
}

export const sessionBusRenderer = {
  mergeCallAndResult: true,
  renderCall(args: Args, options: unknown) {
    const outgoing = outgoingView(args);
    return outgoing
      ? card(
          `Sending → ${outgoing.target}`,
          outgoing.body,
          "dim",
          isExpanded(options),
        )
      : card(`Session bus · ${args.op ?? "coordination"}`, "", "dim", false);
  },
  renderResult(
    result: BusRenderResult,
    options: unknown,
    _theme: unknown,
    args?: Args,
  ) {
    const expanded = isExpanded(options);
    const outgoing = outgoingView(args, result);
    const details = result.details as { waited?: unknown } | undefined;
    const reply = replyCard(details?.waited, expanded);
    if (!outgoing)
      return (
        reply ??
        card(
          `Session bus · ${args?.op ?? "result"}`,
          result.content.map((part) => part.text).join("\n"),
          result.isError ? "error" : "success",
          expanded,
        )
      );
    const { label, target, summary, status, body, error } = outgoing;
    const sent = card(
      `${label} → ${target}${summary ? ` · ${summary}` : ""}`,
      body,
      status === "pending" ? "dim" : status,
      expanded,
      error,
    );
    return reply ? jsx("col", { children: [sent, reply] }) : sent;
  },
};
