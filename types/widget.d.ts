/**
 * Factory to build the public FormsmdWidget namespace bound to Formsmd.
 *
 * @param {Function} FormsmdClass
 */
export function createFormsmdWidgetAPI(FormsmdClass: Function): {
	popup: (
		template: any,
		options: any,
	) => {
		open: Function;
		close: Function;
		toggle: Function;
		destroy: Function;
		element: HTMLElement;
		instance: any | null;
	};
	slider: (
		template: any,
		options: any,
	) => {
		open: Function;
		close: Function;
		toggle: Function;
		destroy: Function;
		element: HTMLElement;
		instance: any | null;
	};
	sidetab: (
		template: any,
		options: any,
	) => {
		open: Function;
		close: Function;
		toggle: Function;
		destroy: Function;
		element: HTMLElement;
		instance: any | null;
	};
	popover: (
		template: any,
		options: any,
	) => {
		open: Function;
		close: Function;
		toggle: Function;
		destroy: Function;
		element: HTMLElement;
		instance: any | null;
	};
};
