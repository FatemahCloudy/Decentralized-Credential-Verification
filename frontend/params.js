const { keccak256, toUtf8Bytes } = require("ethers");

const ids = ["202247320", "202272760"]; // both KFUPM IDs
const groupNumber = 8;                  // your group number

const programs = ["Computer Engineering", "Information Systems",
  "Electrical Engineering", "Software Engineering", "Computer Science"];

const concatenated = [...ids].sort().join("");
const instCode = keccak256(toUtf8Bytes(concatenated)).slice(2, 10);

console.log("Concatenated IDs:", concatenated);
console.log("instCode:", instCode);
console.log("Institution name:", "KFUPM-" + instCode);
console.log("Program:", programs[groupNumber % 5]);
