import { CardType } from "src/data/data-structures/card/questions/question";
import {
    CardFrontBack,
    CardFrontBackUtil,
    joinEditedQuestion,
    QuestionTypeClozeFormatter,
    splitQuestionForEdit,
} from "src/data/data-structures/card/questions/question-type";
import { DEFAULT_SETTINGS, SRSettings } from "src/data/settings";

test("CardType.SingleLineBasic", () => {
    expect(CardFrontBackUtil.expand(CardType.SingleLineBasic, "A::B", DEFAULT_SETTINGS)).toEqual([
        new CardFrontBack("A", "B"),
    ]);
});

test("CardType.SingleLineReversed", () => {
    expect(
        CardFrontBackUtil.expand(CardType.SingleLineReversed, "A:::B", DEFAULT_SETTINGS),
    ).toEqual([new CardFrontBack("A", "B"), new CardFrontBack("B", "A")]);
});

describe("CardType.MultiLineBasic", () => {
    test("Basic", () => {
        expect(
            CardFrontBackUtil.expand(
                CardType.MultiLineBasic,
                "A1\nA2\n?\nB1\nB2",
                DEFAULT_SETTINGS,
            ),
        ).toEqual([new CardFrontBack("A1\nA2", "B1\nB2")]);
    });
});

test("CardType.MultiLineReversed", () => {
    expect(
        CardFrontBackUtil.expand(
            CardType.MultiLineReversed,
            "A1\nA2\n??\nB1\nB2",
            DEFAULT_SETTINGS,
        ),
    ).toEqual([new CardFrontBack("A1\nA2", "B1\nB2"), new CardFrontBack("B1\nB2", "A1\nA2")]);
});

test("CardType.Cloze", () => {
    const clozeFormatter = new QuestionTypeClozeFormatter();

    expect(
        CardFrontBackUtil.expand(
            CardType.Cloze,
            "This is a very ==interesting== test",
            DEFAULT_SETTINGS,
        ),
    ).toEqual([
        new CardFrontBack(
            "This is a very " + clozeFormatter.asking() + " test",
            "This is a very " + clozeFormatter.showingAnswer("interesting") + " test",
        ),
    ]);

    const settings2: SRSettings = DEFAULT_SETTINGS;
    settings2.clozePatterns = [
        "==[123;;]answer[;;hint]==",
        "**[123;;]answer[;;hint]**",
        "{{[123;;]answer[;;hint]}}",
    ];

    expect(
        CardFrontBackUtil.expand(CardType.Cloze, "This is a very **interesting** test", settings2),
    ).toEqual([
        new CardFrontBack(
            "This is a very " + clozeFormatter.asking() + " test",
            "This is a very " + clozeFormatter.showingAnswer("interesting") + " test",
        ),
    ]);

    expect(
        CardFrontBackUtil.expand(CardType.Cloze, "This is a very {{interesting}} test", settings2),
    ).toEqual([
        new CardFrontBack(
            "This is a very " + clozeFormatter.asking() + " test",
            "This is a very " + clozeFormatter.showingAnswer("interesting") + " test",
        ),
    ]);

    expect(
        CardFrontBackUtil.expand(
            CardType.Cloze,
            "This is a really very {{interesting}} and ==fascinating== and **great** test",
            settings2,
        ),
    ).toEqual([
        new CardFrontBack(
            "This is a really very interesting and <span style='color:#2196f3'>[...]</span> and great test",
            "This is a really very interesting and <span style='color:#2196f3'>fascinating</span> and great test",
        ),
        new CardFrontBack(
            "This is a really very interesting and fascinating and <span style='color:#2196f3'>[...]</span> test",
            "This is a really very interesting and fascinating and <span style='color:#2196f3'>great</span> test",
        ),
        new CardFrontBack(
            "This is a really very <span style='color:#2196f3'>[...]</span> and fascinating and great test",
            "This is a really very <span style='color:#2196f3'>interesting</span> and fascinating and great test",
        ),
    ]);
});

describe("splitQuestionForEdit & joinEditedQuestion", () => {
    test("MultiLineBasic splits on separator line even when question and answer contain '?'", () => {
        const question = "What is the capital of France?\nAnd why?\n?\nParis?\nYes, Paris.";
        const split = splitQuestionForEdit(CardType.MultiLineBasic, question, DEFAULT_SETTINGS);
        expect(split).toEqual({
            front: "What is the capital of France?\nAnd why?",
            back: "Paris?\nYes, Paris.",
            separator: "?",
        });
        expect(
            joinEditedQuestion(CardType.MultiLineBasic, split.front, split.back, split.separator),
        ).toEqual(question);
    });

    test("MultiLineReversed splits on '??' line even when text contains '??'", () => {
        const question = "Wait what??\n??\nReally??\nLine 2";
        const split = splitQuestionForEdit(CardType.MultiLineReversed, question, DEFAULT_SETTINGS);
        expect(split).toEqual({
            front: "Wait what??",
            back: "Really??\nLine 2",
            separator: "??",
        });
        expect(
            joinEditedQuestion(
                CardType.MultiLineReversed,
                split.front,
                split.back,
                split.separator,
            ),
        ).toEqual(question);
    });

    test("SingleLineBasic preserves extra '::' occurrences in the answer", () => {
        const question = "C++ vector :: std::vector<int>";
        const split = splitQuestionForEdit(CardType.SingleLineBasic, question, DEFAULT_SETTINGS);
        expect(split).toEqual({
            front: "C++ vector ",
            back: " std::vector<int>",
            separator: "::",
        });
        expect(
            joinEditedQuestion(CardType.SingleLineBasic, split.front, split.back, split.separator),
        ).toEqual(question);
    });

    test("SingleLineReversed preserves extra ':::' occurrences in the answer", () => {
        const question = "Term ::: Definition ::: Note";
        const split = splitQuestionForEdit(CardType.SingleLineReversed, question, DEFAULT_SETTINGS);
        expect(split).toEqual({
            front: "Term ",
            back: " Definition ::: Note",
            separator: ":::",
        });
        expect(
            joinEditedQuestion(
                CardType.SingleLineReversed,
                split.front,
                split.back,
                split.separator,
            ),
        ).toEqual(question);
    });

    test("Cloze uses single text box with null separator", () => {
        const question = "The ==quick== brown ==fox==";
        const split = splitQuestionForEdit(CardType.Cloze, question, DEFAULT_SETTINGS);
        expect(split).toEqual({
            front: question,
            back: "",
            separator: null,
        });
        expect(
            joinEditedQuestion(CardType.Cloze, split.front, split.back, split.separator),
        ).toEqual(question);
    });

    test("Falls back safely to single text box when separator is not found", () => {
        const mlSplit = splitQuestionForEdit(
            CardType.MultiLineBasic,
            "No separator here",
            DEFAULT_SETTINGS,
        );
        expect(mlSplit).toEqual({ front: "No separator here", back: "", separator: null });

        const slSplit = splitQuestionForEdit(
            CardType.SingleLineBasic,
            "No separator here",
            DEFAULT_SETTINGS,
        );
        expect(slSplit).toEqual({ front: "No separator here", back: "", separator: null });
    });
});
