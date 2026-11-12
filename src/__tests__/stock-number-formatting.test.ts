import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatStockNumber, formatStockCatalogCount, formatStockShares } from "../lib/format";

describe("Stock Number & Privacy Display Formatter", () => {
  it("formats stock numbers as rounded statements with '+' for regular users", () => {
    // Exact user requirement example: "like 1500+"
    assert.equal(formatStockNumber(1500, false), "1500+");
    assert.equal(formatStockNumber(1524, false), "1500+");
    assert.equal(formatStockNumber(1890, false), "1500+");
    assert.equal(formatStockNumber(2300, false), "2000+");

    // Smaller ranges
    assert.equal(formatStockNumber(8, false), "8+");
    assert.equal(formatStockNumber(24, false), "20+");
    assert.equal(formatStockNumber(78, false), "70+");
    assert.equal(formatStockNumber(240, false), "200+");
    assert.equal(formatStockNumber(650, false), "600+");

    // Larger ranges
    assert.equal(formatStockNumber(12500, false), "12000+");
    assert.equal(formatStockNumber(250000, false), "250000+");
    assert.equal(formatStockNumber(0, false), "0");
  });

  it("shows exact numbers only for privileged admins and owner", () => {
    assert.equal(formatStockNumber(1500, true), "1,500");
    assert.equal(formatStockNumber(1524, true), "1,524");
    assert.equal(formatStockNumber(1524.5, true), "1,524.5");
    assert.equal(formatStockNumber(8, true), "8");
    assert.equal(formatStockNumber(24, true), "24");
    assert.equal(formatStockNumber(78, true), "78");
  });

  it("formats stock catalog count as round statement (1500+) for regular users, and exact for staff", () => {
    // For standard users: marketing universe round statement
    assert.equal(formatStockCatalogCount(51, false), "1500+");
    assert.equal(formatStockCatalogCount(1524, false), "1500+");

    // For admins and owner: exact number
    assert.equal(formatStockCatalogCount(51, true), "51");
    assert.equal(formatStockCatalogCount(1524, true), "1,524");
  });

  it("formats stock share quantities with suffix appropriately", () => {
    // Non-privileged (public/member): rounded
    assert.equal(formatStockShares(1524, false), "1500+ sh");
    assert.equal(formatStockShares(1524, false, "shares"), "1500+ shares");
    assert.equal(formatStockShares(25, false), "25+ sh");

    // Privileged (admin/owner): exact
    assert.equal(formatStockShares(1524.5, true), "1,524.5 sh");
    assert.equal(formatStockShares(1524, true, "shares"), "1,524 shares");
  });
});
