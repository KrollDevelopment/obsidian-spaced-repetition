import { SM2_SCHEDULE_INFO_EXTRACTOR, SR_COMMENT_AND_WHITESPACE_FINDER } from "src/data/constants";

describe("FLASHCARD_SCHEDULE_INFO", () => {
    test("SR comment without sibling cards", () => {
        const text: string = "<!--SR:!2023-09-02,4,270-->";
        expect(SR_COMMENT_AND_WHITESPACE_FINDER.test(text)).toEqual(true);
    });

    test("Multiple SR comments without sibling cards", () => {
        const text: string = "<!--SR:!2023-09-02,4,270-->Test<!--SR:!2023-09-02,4,270-->";
        expect(text.match(SR_COMMENT_AND_WHITESPACE_FINDER)).toEqual([
            "<!--SR:!2023-09-02,4,270-->",
            "<!--SR:!2023-09-02,4,270-->",
        ]);
    });

    test("SR comment with sibling cards", () => {
        const text: string =
            "<!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270-->";
        expect(SR_COMMENT_AND_WHITESPACE_FINDER.test(text)).toEqual(true);
    });

    test("Multiple SR comments with sibling cards", () => {
        const text: string =
            "<!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270-->Test<!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270-->";
        expect(text.match(SR_COMMENT_AND_WHITESPACE_FINDER)).toEqual([
            "<!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270-->",
            "<!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270-->",
        ]);
    });

    test("SR comment with leading newline character", () => {
        const text: string = "\n<!--SR:!2023-09-02,4,270-->";
        expect(SR_COMMENT_AND_WHITESPACE_FINDER.test(text)).toEqual(true);
    });

    test("Remove SR comments from text", () => {
        const text: string =
            "<!--SR:!2023-09-02,4,270-->\n<!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270--><!--SR:!2023-09-02,4,270-->\n <!--SR:!2023-09-02,4,270-->\n<!--SR:!2023-09-02,4,270-->Hello <!--SR:!2023-09-02,4,270--> World<!--SR:!2023-09-02,4,270-->!\n\n<!--SR:!2023-09-02,4,270--><!--SR:!2023-09-02,4,270--><!--SR:!2023-09-02,4,270!2023-09-02,5,270!2023-09-02,6,270!2023-09-02,7,270-->";
        expect(text.replace(SR_COMMENT_AND_WHITESPACE_FINDER, "")).toEqual("\nHello World!\n");
    });
});

describe("SM2_SCHEDULE_INFO_EXTRACTOR", () => {
    test("Matches 3-field and 4-field SM-2 scheduling comments", () => {
        const matches3 = [..."<!--SR:!2023-09-02,4,270-->".matchAll(SM2_SCHEDULE_INFO_EXTRACTOR)];
        expect(matches3).toHaveLength(1);
        expect(matches3[0][1]).toEqual("2023-09-02");
        expect(matches3[0][2]).toEqual("4");
        expect(matches3[0][3]).toEqual("270");

        const matches4 = [
            ..."<!--SR:!2023-09-02,4,270,15-->".matchAll(SM2_SCHEDULE_INFO_EXTRACTOR),
        ];
        expect(matches4).toHaveLength(1);
        expect(matches4[0][1]).toEqual("2023-09-02");
        expect(matches4[0][2]).toEqual("4");
        expect(matches4[0][3]).toEqual("270");
        expect(matches4[0][4]).toEqual("15");
    });

    test("Does not suffer catastrophic backtracking on malformed trailing digits", () => {
        const malformed = `<!--SR:!2023-09-02,4,270,${"1".repeat(40)}x-->`;
        const start = Date.now();
        const matches = [...malformed.matchAll(SM2_SCHEDULE_INFO_EXTRACTOR)];
        const elapsedMs = Date.now() - start;
        expect(matches).toHaveLength(0);
        expect(elapsedMs).toBeLessThan(100);
    });
});
