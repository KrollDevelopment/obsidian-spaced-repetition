import { TFile, Vault } from "obsidian";

import { NoteDataFileModifier } from "src/data/data-store/notes-data-store/note-data-file-modifier";
import SRPlugin from "src/main";

describe("NoteDataFileModifier.removeTagsFromFile", () => {
    function createModifierAndVault(initialContent: string) {
        let content = initialContent;
        const plugin = {
            app: {
                fileManager: {
                    processFrontMatter: jest.fn(() => Promise.resolve()),
                },
            },
        } as unknown as SRPlugin;

        const vault = {
            process: jest.fn((_file: TFile, fn: (data: string) => string) => {
                content = fn(content);
                return Promise.resolve(content);
            }),
        } as unknown as Vault;

        return {
            modifier: new NoteDataFileModifier(plugin),
            vault,
            getContent: () => content,
        };
    }

    test("Removes matching tags and nested subtags without corrupting sibling tags", async () => {
        const { modifier, vault, getContent } = createModifierAndVault(
            "Keep #flashcards-other, drop #flashcards and #flashcards/math/algebra-1 and #flashcards/sub_deck.",
        );
        const tags = ["#flashcards"];
        await modifier.removeTagsFromFile(vault, {} as TFile, tags);
        expect(getContent()).toEqual("Keep #flashcards-other, drop  and  and .");
    });

    test("Safely escapes regex metacharacters in tags", async () => {
        const { modifier, vault, getContent } = createModifierAndVault(
            "Tags: #c++ #c++/stl #c #cpp",
        );
        await modifier.removeTagsFromFile(vault, {} as TFile, ["#c++"]);
        expect(getContent()).toEqual("Tags:   #c #cpp");
    });

    test("Does not suffer catastrophic backtracking on long slash-heavy input", async () => {
        const longInput = `#flashcards${"/a".repeat(500)}!`;
        const { modifier, vault, getContent } = createModifierAndVault(longInput);
        const start = Date.now();
        await modifier.removeTagsFromFile(vault, {} as TFile, ["#flashcards"]);
        const elapsedMs = Date.now() - start;
        expect(getContent()).toEqual("!");
        expect(elapsedMs).toBeLessThan(100);
    });
});
