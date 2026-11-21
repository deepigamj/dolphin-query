import { describe, expect, it } from "vitest";
import { getStatementType, isReadOnlySql } from "./sql-kind";

describe("only read-only queries run on the sample database", () => {
  it("runs a plain SELECT", () => {
    expect(isReadOnlySql("SELECT name FROM customers LIMIT 5")).toBe(true);
  });
  it("runs a WITH ... SELECT", () => {
    expect(isReadOnlySql("WITH t AS (SELECT 1 AS x) SELECT x FROM t")).toBe(true);
  });
  it("does not run CREATE TABLE", () => {
    expect(isReadOnlySql("CREATE TABLE students (id int)")).toBe(false);
  });
  it("does not run INSERT", () => {
    expect(isReadOnlySql("INSERT INTO customers (name) VALUES ('Ravi')")).toBe(false);
  });
  it("does not run several statements", () => {
    expect(isReadOnlySql("SELECT 1; DELETE FROM orders")).toBe(false);
  });
});

describe("statement type label", () => {
  it("names CREATE TABLE", () => {
    expect(getStatementType("CREATE TABLE students (id int)")).toBe("CREATE TABLE");
  });
  it("names UPDATE", () => {
    expect(getStatementType("UPDATE products SET price = 1")).toBe("UPDATE");
  });
});
