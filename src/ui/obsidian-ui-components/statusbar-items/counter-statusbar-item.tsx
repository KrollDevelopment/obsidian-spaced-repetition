import SRPlugin from "src/main";
import TextStatusBarItem from "src/ui/obsidian-ui-components/statusbar-items/text-statusbar-item";
import { StatusBarItemPurpose } from "src/ui/status-bar-manager";

export default class CounterStatusBarItem extends TextStatusBarItem {
    protected count: number = 0;
    private readonly label: string;

    constructor(
        plugin: SRPlugin,
        type: StatusBarItemPurpose,
        props: {
            icon: string;
            text: string;
            count: number;
            hideIcon?: boolean;
            show?: boolean;
            tooltip?: string;
            tooltipPosition?: string;
            onClick?: () => unknown;
        },
    ) {
        const label = props.text.trimStart();
        super(plugin, type, {
            ...props,
            text: `${props.count} ${label}`,
        });
        this.count = props.count;
        this.label = label;
    }

    setCounter(count: number): void {
        this.count = count;
        this.setText(`${this.count} ${this.label}`);
    }

    getCount(): number {
        return this.count;
    }
}
