import "src/ui/obsidian-ui-components/modals/edit-modal.css";
import { App, ButtonComponent, Modal } from "obsidian";

import { Card } from "src/data/data-structures/card/card";
import { CardType } from "src/data/data-structures/card/questions/question";
import {
    joinEditedQuestion,
    splitQuestionForEdit,
} from "src/data/data-structures/card/questions/question-type";
import { SRSettings } from "src/data/settings";
import { t } from "src/lang/helpers";
import { TextDirection } from "src/utils/strings";

// from https://github.com/chhoumann/quickadd/blob/bce0b4cdac44b867854d6233796e3406dfd163c6/src/gui/GenericInputPrompt/GenericInputPrompt.ts#L5
export class FlashcardEditModal extends Modal {
    public changedText: string;
    public waitForClose: Promise<string>;

    public textAreaFront: HTMLTextAreaElement;
    public textAreaBack: HTMLTextAreaElement;
    private saveButton: ButtonComponent;

    private resolvePromise: ((input: string) => void) | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private rejectPromise: ((reason?: any) => void) | null = null;
    private didSaveChanges = false;
    private textDirection: TextDirection;
    private textFront: string = "";
    private textBack: string = "";
    private separator: string | null;
    private currentCard: Card;
    private cardType: CardType;

    public static Prompt(
        app: App,
        settings: SRSettings,
        currentCard: Card,
        placeholder: string,
        textDirection: TextDirection,
    ): Promise<string> {
        const newPromptModal = new FlashcardEditModal(
            app,
            settings,
            currentCard,
            placeholder,
            textDirection,
        );
        return newPromptModal.waitForClose;
    }

    constructor(
        app: App,
        settings: SRSettings,
        currentCard: Card,
        existingText: string,
        textDirection: TextDirection,
    ) {
        super(app);

        this.changedText = existingText;
        this.textDirection = textDirection;
        this.currentCard = currentCard;

        // Split question/answer using the same separator rules as the card parser
        this.cardType = this.currentCard.question.questionType;
        const parsedEditText = splitQuestionForEdit(this.cardType, existingText, settings);
        this.textFront = parsedEditText.front;
        this.textBack = parsedEditText.back;
        this.separator = parsedEditText.separator;

        this.waitForClose = new Promise<string>((resolve, reject) => {
            this.resolvePromise = resolve;
            this.rejectPromise = reject;
        });

        // Init static elements in ui
        this.modalEl.addClasses(["sr-modal", "sr-edit-modal"]);

        this.contentEl.empty();
        this.contentEl.addClass("sr-edit-view");

        const title = this.contentEl.createDiv();
        title.setText(t("EDIT_CARD"));
        title.addClass("sr-title");

        if (this.separator !== null) {
            const frontLabel = this.contentEl.createDiv();
            frontLabel.setText(t("EDIT_CARD_FRONT"));
            frontLabel.addClass("sr-edit-label");
        }

        this.textAreaFront = this.contentEl.createEl("textarea");
        this.textAreaFront.addClass("sr-input");
        this.textAreaFront.value = this.textFront;
        this.textAreaFront.addEventListener("keydown", this.keyListenerCallback);
        this.textAreaFront.addEventListener("input", this.emptyListenerCallback);

        if (this.textDirection === TextDirection.Rtl) {
            this.textAreaFront.setAttribute("dir", "rtl");
        }

        if (this.separator !== null) {
            const backLabel = this.contentEl.createDiv();
            backLabel.setText(t("EDIT_CARD_BACK"));
            backLabel.addClass("sr-edit-label");
        }

        this.textAreaBack = this.contentEl.createEl("textarea");
        this.textAreaBack.addClass("sr-input");
        if (this.separator === null) {
            this.textAreaBack.addClass("sr-is-hidden");
        } else {
            this.textAreaBack.value = this.textBack;
            this.textAreaBack.addEventListener("keydown", this.keyListenerCallback);
            this.textAreaBack.addEventListener("input", this.emptyListenerCallback);

            if (this.textDirection === TextDirection.Rtl) {
                this.textAreaBack.setAttribute("dir", "rtl");
            }
        }

        const response: HTMLDivElement = this.contentEl.createDiv();
        response.addClass("sr-response");

        const saveButton = new ButtonComponent(response);
        saveButton.setClass("sr-response-button");
        saveButton.setClass("sr-save-button");
        saveButton.setClass("sr-bg-green");
        saveButton.setButtonText(t("SAVE"));
        saveButton.onClick((evt) => {
            this.saveClickCallback(evt);
        });

        this.saveButton = saveButton;
        this.updateSaveButtonState();

        const button = response.createEl("button");
        button.addClasses(["sr-response-button", "sr-dummy-button"]);
        button.setText("");

        const cancelButton = new ButtonComponent(response);
        cancelButton.setClass("sr-response-button");
        cancelButton.setClass("sr-cancel-button");
        cancelButton.setClass("sr-bg-red");
        cancelButton.setButtonText(t("CANCEL"));
        cancelButton.onClick((evt) => {
            this.cancelClickCallback(evt);
        });

        this.open();
    }

    /**
     * Opens the EditModal
     */
    async onOpen() {
        await super.onOpen();
        if (this.textAreaFront !== null) {
            this.textAreaFront.focus();
        }
    }

    /**
     * Closes the EditModal
     */
    onClose() {
        super.onClose();
        this.resolveInput();
        this.removeInputListener();
    }

    // -> Functions & helpers

    private saveClickCallback = (_: MouseEvent) => this.save();

    private cancelClickCallback = (_: MouseEvent) => this.close();

    private isInputInvalid(): boolean {
        const isBackEmpty =
            this.textAreaBack === null || this.separator === null
                ? false
                : this.textAreaBack.value.trim().length === 0;
        const isFrontEmpty =
            this.textAreaFront !== null && this.textAreaFront.value.trim().length === 0;

        return isBackEmpty || isFrontEmpty;
    }

    private updateSaveButtonState(): void {
        this.saveButton.setDisabled(this.isInputInvalid());
    }

    private emptyListenerCallback = (_: Event) => {
        this.updateSaveButtonState();
    };

    private keyListenerCallback = (evt: KeyboardEvent) => {
        if (evt.key === "Tab") {
            evt.preventDefault();

            const textarea = evt.target as HTMLTextAreaElement;
            const currentCaretStartPosition = textarea.selectionStart;
            const currentCaretEndPosition = textarea.selectionEnd;
            const newEndPosition = currentCaretStartPosition + 1;

            textarea.setRangeText("\t", currentCaretStartPosition, currentCaretEndPosition);
            textarea.setSelectionRange(newEndPosition, newEndPosition);
        }

        if ((evt.ctrlKey || evt.metaKey) && evt.key === "Enter") {
            evt.preventDefault();
            this.save();
        }
    };

    private save() {
        if (this.isInputInvalid()) return;
        this.didSaveChanges = true;
        this.changedText = joinEditedQuestion(
            this.cardType,
            this.textAreaFront.value,
            this.textAreaBack.value,
            this.separator,
        );
        this.close();
    }

    private resolveInput() {
        if (this.rejectPromise === null || this.resolvePromise === null) return;

        if (!this.didSaveChanges) this.rejectPromise(t("NO_INPUT"));
        else this.resolvePromise(this.changedText);
    }

    private removeInputListener() {
        if (this.textAreaFront !== null) {
            this.textAreaFront.removeEventListener("keydown", this.keyListenerCallback);
            this.textAreaFront.removeEventListener("input", this.emptyListenerCallback);
        }

        if (this.textAreaBack !== null) {
            this.textAreaBack.removeEventListener("keydown", this.keyListenerCallback);
            this.textAreaBack.removeEventListener("input", this.emptyListenerCallback);
        }
    }
}
