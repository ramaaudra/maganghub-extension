import { NotALowonganError, parseDetailHtml } from "@/lib/parse";
import type { OffscreenRequest, OffscreenResponse } from "@/lib/refresh";

/**
 * MV3 offscreen document (ADR-0005). The background asks us to fetch a
 * Lowongan's public detail-page URL and parse it. We run with a full browser
 * context (passes Cloudflare), use `DOMParser` to parse, and send credentials:
 * 'omit' so no SiapKerja session/cookies are attached (ADR-0001).
 *
 * This is the only network the extension performs; it hits the public
 * MagangHub detail page only.
 */

browser.runtime.onMessage.addListener(
	(
		message: OffscreenRequest,
		_sender,
		sendResponse: (r: OffscreenResponse) => void,
	) => {
		if (message?.type !== "fetchAndParse") return false; // not for us
		void (async () => {
			try {
				sendResponse(await handleFetchAndParse(message));
			} catch (err) {
				sendResponse({
					ok: false,
					uuid: message.uuid,
					error: `offscreen crash: ${String(err)}`,
				});
			}
		})();
		return true; // keep the message channel open for the async response
	},
);

async function handleFetchAndParse(
	request: OffscreenRequest,
): Promise<OffscreenResponse> {
	const { uuid, url } = request;

	let res: Response;
	try {
		res = await fetch(url, {
			credentials: "omit",
			redirect: "follow",
			headers: { accept: "text/html,application/xhtml+xml" },
		});
	} catch (err) {
		return { ok: false, uuid, error: `network: ${String(err)}` };
	}

	if (!res.ok) {
		return {
			ok: false,
			uuid,
			error: `HTTP ${res.status}`,
			httpStatus: res.status,
		};
	}

	let html: string;
	try {
		html = await res.text();
	} catch (err) {
		return { ok: false, uuid, error: `read body: ${String(err)}` };
	}

	try {
		const parsed = parseDetailHtml(html);
		return { ok: true, uuid, parsed };
	} catch (err) {
		if (err instanceof NotALowonganError) {
			return { ok: false, uuid, error: "not a Lowongan detail page" };
		}
		return { ok: false, uuid, error: `parse: ${String(err)}` };
	}
}
