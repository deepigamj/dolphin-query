import { describe, expect, it } from "vitest";
import { nextProblem, pickProblem, topicStatus } from "./practice-progress";

const problems = [
  { id: "a", topic: "SELECT", difficulty: "Easy" },
  { id: "b", topic: "JOIN", difficulty: "Medium" },
  { id: "c", topic: "JOIN", difficulty: "Hard" },
];

describe("practice progress", () => {
  it("marks a topic complete only when all its problems are solved", () => {
    expect(topicStatus(problems, new Set(["b"]), "JOIN")).toEqual({ solved: 1, total: 2, complete: false });
    expect(topicStatus(problems, new Set(["b", "c"]), "JOIN").complete).toBe(true);
    expect(topicStatus(problems, new Set(["a"]), "SELECT").complete).toBe(true);
  });

  it("switching topic shows that topic's first unsolved question", () => {
    const join = problems.filter((p) => p.topic === "JOIN");
    expect(pickProblem(join, new Set())?.id).toBe("b");
    expect(pickProblem(join, new Set(["b"]))?.id).toBe("c");
  });

  it("next problem moves forward and wraps around", () => {
    expect(nextProblem(problems, "a")?.id).toBe("b");
    expect(nextProblem(problems, "c")?.id).toBe("a");
  });
});
