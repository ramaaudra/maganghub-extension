import { NotALowonganError, parseDetailHtml } from "@/lib/parse";
import type { OffscreenRequest, OffscreenResponse } from "@/lib/refresh";

browser.runtime.onMessage.addListener(
	(
		message: OffscreenRequest,
		_sender,
		sendResponse: (r: OffscreenResponse) => void,
	) => {
		if (message?.type !== "fetchAndParse") return false;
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
		return true;
	},
);

async function handleFetchAndParse(
	request: OffscreenRequest,
): Promise<OffscreenResponse> {
	const { uuid, url } = request;

	if (request.testBody !== undefined) {
		return respondFromText(uuid, request.testStatus ?? 200, request.testBody);
	}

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

	return respondFromText(uuid, 200, html);
}

function respondFromText(
	uuid: string,
	status: number,
	html: string,
): OffscreenResponse {
	if (!(status >= 200 && status < 300)) {
		return { ok: false, uuid, error: `HTTP ${status}`, httpStatus: status };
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
