import test from "node:test";
import assert from "node:assert/strict";
import {
  BOOK, bookEligible, bookLayout, currentPage, fitsSheet, outerHeight, pageAngle, pageProgress, stageState,
  turnAmount, turnShade, underShade,
} from "../lib/book-flip";

test("book: layout keeps sheets clear of the header and inside the screen", () => {
  for (const vh of [620, 720, 900, 1080, 1440]) {
    const { pageH, top, unit } = bookLayout(vh);
    assert.ok(top >= BOOK.top);
    assert.ok(top + pageH <= vh - BOOK.bottom + 1, `${vh}: sheet fits`);
    assert.ok(pageH <= BOOK.maxPageH);
    assert.ok(unit > 0 && unit < vh);
  }
  assert.equal(outerHeight(4, 800), 800 + 3 * bookLayout(800).unit);
  assert.equal(outerHeight(1, 800), 800, "a single page reserves no extra scroll");
});

test("book: scroll maps to page progress and each sheet turns one after another", () => {
  const unit = 700;
  assert.equal(pageProgress(-50, unit, 4), 0);
  assert.equal(pageProgress(350, unit, 4), 0.5);
  assert.equal(pageProgress(99999, unit, 4), 3);
  assert.equal(pageProgress(10, 0, 4), 0, "bad input is safe");
  assert.equal(turnAmount(0.5, 0), 0.5);
  assert.equal(turnAmount(0.5, 1), 0, "the next sheet waits its turn");
  assert.equal(turnAmount(2.4, 1), 1, "earlier sheets stay turned");
  assert.equal(currentPage(0.49, 4), 0);
  assert.equal(currentPage(0.51, 4), 1);
  assert.equal(currentPage(9, 4), 3);
});

test("book: the turn lifts toward the viewer, past edge-on, with matching shading", () => {
  assert.equal(pageAngle(0), 0);
  assert.equal(pageAngle(1), -BOOK.maxAngle);
  assert.ok(BOOK.maxAngle > 90, "ends beyond edge-on so the back face is hidden");
  let prev = 0;
  for (let t = 0; t <= 1; t += 0.05) {
    const a = pageAngle(t);
    assert.ok(a <= prev + 1e-9, "angle only increases in magnitude");
    prev = a;
  }
  assert.ok(Math.abs(pageAngle(0.5) + BOOK.maxAngle / 2) < 1e-9, "ease in-out is symmetric");
  assert.ok(turnShade(1) <= 0.55 && turnShade(0) === 0);
  assert.equal(underShade(0), 0);
  assert.equal(underShade(1), 0);
  assert.ok(underShade(0.3) > underShade(0.8));
});

test("book: the stage is pinned only while the section is being read", () => {
  assert.equal(stageState(-1, 2100), "before");
  assert.equal(stageState(0, 2100), "before");
  assert.equal(stageState(1, 2100), "pinned");
  assert.equal(stageState(2099, 2100), "pinned");
  assert.equal(stageState(2100, 2100), "after");
});

test("book: only roomy, fast screens get the book; content must fit a sheet", () => {
  const ok = { w: 1440, h: 900, scrollY: 0, lowEnd: false };
  assert.equal(bookEligible(ok), true);
  assert.equal(bookEligible({ ...ok, w: 800 }), false);
  assert.equal(bookEligible({ ...ok, h: 500 }), false);
  assert.equal(bookEligible({ ...ok, lowEnd: true }), false);
  assert.equal(bookEligible({ ...ok, scrollY: 900 }), false, "arrived mid-page → stay flat");
  const { pageH } = bookLayout(900);
  assert.equal(fitsSheet(pageH - BOOK.pad * 2, pageH), true);
  assert.equal(fitsSheet(pageH, pageH), false);
  assert.equal(fitsSheet(0, pageH), false, "unmeasured content never counts as fitting");
});
