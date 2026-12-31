/**
 * One PDF page's text, as pdf.js gives it, with its links kept.
 *
 * pdf.js's text is only what's printed: a CV's "Portfolio" or "GitHub" keeps
 * its address in a separate link annotation, so reading the text alone
 * loses it. Each linked piece of text is followed by its address in
 * brackets ("Portfolio (https://hamdy.dev)"), unless the text already shows
 * it; a link over no text (an icon) is listed at the end of the page, unless
 * its address is already on it. Pure, so it's tested without pdf.js.
 */

/** The parts of a pdf.js text item this reads. */
export interface PdfTextItem {
    str?: string;
    hasEOL?: boolean;
    /** [a, b, c, d, x, y]: x and y are where the text starts, on its baseline. */
    transform?: number[];
    width?: number;
    height?: number;
}

/** A link annotation: its address and the box it covers, [x1, y1, x2, y2] in page units. */
export interface PdfLink {
    url: string;
    rect: number[];
}

/** How far above or below a link's box a line of text may sit and still belong to it. */
const SLACK = 2;

/** A run of text and the link it belongs to (an index into the links, or -1). */
interface Piece {
    text: string;
    owner: number;
}

/**
 * The item cut into runs by link. pdf.js often hands back a whole line as one
 * item ("Portfolio | GitHub"), so each character is placed along the item's
 * width (evenly: the text items carry no per-character positions) and given
 * to the link whose box holds its middle.
 */
function piecesOf(item: PdfTextItem & { str: string }, links: readonly PdfLink[]): Piece[] {
    const [, , , , x, y] = item.transform ?? [];
    const chars = Array.from(item.str);
    if (x === undefined || y === undefined || chars.length === 0) return [{ text: item.str, owner: -1 }];

    const midY = y + (item.height ?? 0) / 2;
    const step = (item.width ?? 0) / chars.length;
    const boxes = links.map(({ rect: [x1 = 0, y1 = 0, x2 = 0, y2 = 0] }) => ({
        left: Math.min(x1, x2),
        right: Math.max(x1, x2),
        onLine: midY >= Math.min(y1, y2) - SLACK && midY <= Math.max(y1, y2) + SLACK,
    }));

    const pieces: Piece[] = [];
    chars.forEach((char, i) => {
        const midX = x + step * (i + 0.5);
        const owner = boxes.findIndex((box) => box.onLine && midX >= box.left && midX <= box.right);
        const last = pieces.at(-1);
        if (last && last.owner === owner) last.text += char;
        else pieces.push({ text: char, owner });
    });
    return pieces;
}

/** Letters and digits, plus what joins them inside an address ("me@hamdy.dev", "hamdy.dev/cv"). */
const WORD_START = /^[\p{L}\p{N}@._/-]+/u;
const WORD_END = /[\p{L}\p{N}@._/-]+$/u;

/**
 * Each link's text widened to whole words. Letter positions are estimates
 * (evenly spread), so a box can seem to end inside "Portfolio" or start
 * inside "GitHub"; the rest of a cut word joins the link.
 */
function wholeWords(pieces: Piece[]): Piece[] {
    for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i]!;
        if (piece.owner < 0) continue;
        const before = pieces[i - 1];
        if (before && before.owner < 0 && /^[\p{L}\p{N}]/u.test(piece.text)) {
            const cut = WORD_END.exec(before.text)?.[0] ?? "";
            before.text = before.text.slice(0, before.text.length - cut.length);
            piece.text = cut + piece.text;
        }
        const after = pieces[i + 1];
        if (after && after.owner < 0 && /[\p{L}\p{N}]$/u.test(piece.text)) {
            const cut = WORD_START.exec(after.text)?.[0] ?? "";
            after.text = after.text.slice(cut.length);
            piece.text += cut;
        }
    }
    return pieces.filter((piece) => piece.text !== "");
}

/** The address as a reader would write it: an email or phone number without its scheme. */
function shown(url: string): string {
    return url.replace(/^(mailto|tel):/i, "");
}

/** For comparing text with an address: no scheme, no `www.`, no trailing slash, no spaces, lower case. */
function bare(text: string): string {
    return text
        .toLowerCase()
        .replace(/\s+/g, "")
        .replace(/^(https?:\/\/|mailto:|tel:)/, "")
        .replace(/^www\./, "")
        .replace(/\/+$/, "");
}

function mentions(text: string, url: string): boolean {
    const address = bare(url);
    return address !== "" && text.toLowerCase().replace(/\s+/g, "").replace(/(https?:\/\/)?(www\.)?/g, "").includes(address);
}

/** Spaces and separators a link's box may spill over: its address goes before them. */
const TRAILING = /[\s|·•,;:–—]*$/u;

/** Lines back from pdf.js's text items: a new line where the text says so or moves down the page. */
export function pageText(items: readonly PdfTextItem[], links: readonly PdfLink[]): string {
    const raw: Piece[] = [];
    let lastY: number | null = null;
    for (const item of items) {
        if (typeof item.str !== "string") continue;
        const y = item.transform?.[5] ?? null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > SLACK && raw.at(-1)?.text !== "\n") {
            raw.push({ text: "\n", owner: -1 });
        }
        raw.push(...piecesOf(item as PdfTextItem & { str: string }, links));
        if (item.hasEOL) raw.push({ text: "\n", owner: -1 });
        if (y !== null) lastY = y;
    }

    const pieces = wholeWords(raw);

    // Each link is labelled once, after the last of its text: before any line break that follows.
    const lastPiece = new Map<number, number>();
    pieces.forEach((piece, i) => piece.owner >= 0 && lastPiece.set(piece.owner, i));
    const anchors = new Map<number, string>();
    /** Links over no letters or digits (an icon beside the text): listed at the end, like a link over nothing. */
    const unlabelled = new Set<number>();

    let out = "";
    pieces.forEach((piece, i) => {
        if (piece.owner < 0 || lastPiece.get(piece.owner) !== i) {
            out += piece.text;
            if (piece.owner >= 0) anchors.set(piece.owner, (anchors.get(piece.owner) ?? "") + piece.text);
            return;
        }
        const anchor = (anchors.get(piece.owner) ?? "") + piece.text;
        const url = links[piece.owner]!.url;
        const spill = TRAILING.exec(piece.text)?.[0] ?? "";
        const word = piece.text.slice(0, piece.text.length - spill.length);
        if (!/[\p{L}\p{N}]/u.test(anchor)) unlabelled.add(piece.owner);
        out += mentions(anchor, url) || unlabelled.has(piece.owner) ? piece.text : `${word} (${shown(url)})${spill}`;
    });

    // Links over no text (icons), unless their address is already on the page.
    const listed = new Set<string>();
    for (const [i, { url }] of links.entries()) {
        if ((lastPiece.has(i) && !unlabelled.has(i)) || listed.has(bare(url)) || mentions(out, url)) continue;
        listed.add(bare(url));
        out += `${out === "" || out.endsWith("\n") ? "" : "\n"}${shown(url)}`;
    }
    return out;
}
