const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const randLetter = () => LETTERS[Math.floor(Math.random() * 26)];
const randDigit = () => Math.floor(Math.random() * 10);
export default function generateSkId() {
    return `SK-${randLetter()}${randLetter()}${randLetter()}${randDigit()}${randDigit()}${randDigit()}`;
}
