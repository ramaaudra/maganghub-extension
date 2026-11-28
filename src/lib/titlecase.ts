

const ACRONYMS: ReadonlySet<string> = new Set([

	"PT",
	"CV",
	"UD",
	"PD",
	"NV",
	"TBK",

	"RI",
	"RSUD",
	"RSU",
	"RSUP",
	"RSJ",
	"RS",
	"UPT",
	"UPTD",
	"BPJS",
	"BUMN",
	"BUMD",
	"KPP",
	"KPPN",
	"BPS",
	"BKD",
	"BKN",
	"LPP",
	"LKPP",
	"PN",
	"PA",
	"KUA",
	"SMK",
	"SMA",
	"SMP",
	"SD",
	"MTS",
	"MAN",
	"MIN",
	"PAUD",
	"TK",

	"PLN",
	"KAI",
	"BRI",
	"BNI",
	"BTN",
	"BCA",
	"PDAM",
	"POS",
	"LKBN",
	"LIPI",
	"BRIN",
	"BMKG",
	"BNPB",
	"BPOM",
	"KPK",
	"OJK",
	"PPATK",

	"IT",
	"HR",
	"HRD",
	"K3",
	"QC",
	"QA",
	"UI",
	"UX",
	"API",
	"SDM",
	"TI",
	"TIK",
	"GA",
	"CS",
	"SEO",
	"CSR",
	"PPIC",
	"SOP",
	"ISO",

	"S1",
	"S2",
	"S3",
	"D1",
	"D2",
	"D3",
	"D4",
]);

const PARTICLES: ReadonlySet<string> = new Set([
	"dan",
	"atau",
	"di",
	"ke",
	"dari",
	"pada",
	"untuk",
	"yang",
	"dengan",
	"serta",
	"the",
	"of",
	"and",
	"for",
	"in",
	"at",
]);

const ROMAN_NUMERAL = /^X{0,3}(IX|IV|V?I{0,3})[AB]?$/;

export function isAllCaps(value: string): boolean {
	if (!/\p{Lu}/u.test(value)) return false;
	return !/\p{Ll}/u.test(value);
}

function caseToken(token: string, isFirst: boolean): string {

	const match = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(token);
	if (!match) return token;
	const [, lead, word, trail] = match;
	if (!word) return token;

	const upper = word.toUpperCase();

	if (/\p{N}/u.test(word)) return `${lead}${word}${trail}`;

	let cased: string;
	if (ACRONYMS.has(upper)) {
		cased = upper;
	} else if (ROMAN_NUMERAL.test(upper)) {
		cased = upper;
	} else if (!isFirst && PARTICLES.has(upper.toLowerCase())) {
		cased = upper.toLowerCase();
	} else {

		cased = upper
			.toLowerCase()
			.split(/([-/])/)
			.map((part) => {
				if (part === "-" || part === "/") return part;
				const partUpper = part.toUpperCase();
				if (ACRONYMS.has(partUpper)) return partUpper;
				return part.charAt(0).toUpperCase() + part.slice(1);
			})
			.join("");
	}

	return `${lead}${cased}${trail}`;
}

export function titleCase(value: string): string {
	if (!isAllCaps(value)) return value;

	let seenWord = false;
	return value
		.split(/(\s+)/)
		.map((token) => {
			if (!token || /^\s+$/.test(token)) return token;
			const cased = caseToken(token, !seenWord);
			if (/\p{L}/u.test(token)) seenWord = true;
			return cased;
		})
		.join("");
}
