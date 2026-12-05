/**
 * Base class for every error fami throws.
 * Catch this one to handle any fami validation error.
 */
export class FamiError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "FamiError";
	}
}

/**
 * Thrown when a cookie name is empty or isn't a valid HTTP token
 * (no whitespace, separators, or other special characters).
 */
export class InvalidNameError extends FamiError {
	constructor(name?: string) {
		const message = !name
			? "Name is required"
			: `Invalid name: ${name} (must not contain special characters, separators, or whitespace)`;
		super(message);
		this.name = "InvalidNameError";
	}
}

/**
 * Thrown when a cookie value can't be encoded -- in practice, strings with lone surrogates.
 */
export class InvalidValueError extends FamiError {
	constructor() {
		super("Invalid value; contains characters that cannot be encoded");
		this.name = "InvalidValueError";
	}
}

/**
 * Thrown when an attribute is invalid, or breaks the rules of another attribute or a name prefix
 * (e.g. `SameSite=None` without `Secure`, or a `__Host-` cookie with a `Domain`).
 */
export class InvalidAttributeError extends FamiError {
	/** The attribute that failed validation */
	public readonly attribute: string;
	/** The rejected value, or what's missing / conflicting */
	public readonly value: string;
	/** The allowed values, if the attribute only accepts a fixed set */
	public readonly validValues?: readonly string[];

	constructor(
		attribute: string,
		value: string,
		validValues?: readonly string[],
	) {
		const message = `Invalid ${attribute} value: ${value}${
			validValues ? `. Must be one of: ${validValues.join(", ")}` : ""
		}`;
		super(message);
		this.name = "InvalidAttributeError";
		this.attribute = attribute;
		this.value = value;
		this.validValues = validValues;
	}
}

/**
 * Thrown when `expires` isn't a valid `Date`, including invalid dates like `new Date("")`.
 */
export class InvalidDateError extends FamiError {
	constructor() {
		super("Invalid date; must be a valid Date object");
		this.name = "InvalidDateError";
	}
}
