// Today's date the US way, 12/21/2026, in the reader's own time zone. A page reads it once
// and hands it to its sheet, which never reads the clock itself.
export function today() {
    const now = new Date();
    const two = (number) => String(number).padStart(2, "0");
    return `${two(now.getMonth() + 1)}/${two(now.getDate())}/${now.getFullYear()}`;
}