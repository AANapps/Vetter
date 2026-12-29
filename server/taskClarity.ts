/**
 * How openly a test's tasks say what they test (user, 2026-12-29). By default each task names its skill, as Corprax's
 * library tests do. A company can choose outcome-only tasks instead: the candidate is asked for a result ("What were
 * March's sales?") and has to work out for themselves that the data needs cleaning first.
 */
export const TASK_CLARITY_RULES = `
HOW OPENLY TASKS SAY WHAT TO DO
- CLEAR (the default): every task names the skill it tests, in its title or its first words ("Data cleaning: ...",
  "Forecasting: ...", "Build a chart: ..."), and says what to hand in. It can say a file has errors without listing them.
- OUTCOME ONLY: when the company asks for it ("outcome only", "don't tell them to clean the data", "leave them to work
  out the steps", "make it less obvious"), the task gives only the business question and what form the answer takes
  ("What were March's total sales? Reply to Dana with the figure"). It never mentions or hints at the steps in between.
  To be fair and markable: the data really needs those steps, everything needed to find and settle each problem is
  there for someone who looks, only one answer is right once it's done properly, and the answer from the untouched data
  is wrong and earns nothing. Mark the outcome, and the hidden steps too where the work shows them. Ask the candidate to
  say how they got there or what they found, and mark that they mention the problem. Candidates can read each check's
  description, the task's title and the scenario, so those say only the outcome ("March's total is right", never
  "Duplicates removed"); the hidden steps go in the plan's briefs, expected answers and rubrics, which only the company
  sees. Where another rule here says to name a planted problem, name it only there.
- The company can mix the two, task by task. Say which each task is in the plan's brief ("Outcome only: ..."), and keep
  to it when writing the task.

TEST THE WHOLE JOB, NOT ONE SKILL OVER AND OVER
- Unless the company asked for one specific thing, the tasks cover the job's different main duties. Never fill a test
  with versions of one task, such as totals of the same data under different conditions.
- For data and analysis work that means a spread of: cleaning data, analysis, building a chart or dashboard, forecasting
  or comparing against a target, checking a figure, and stating the findings in words (what it shows, why, how sure they
  are and what to do), as far as the job includes them. Unless the company asked for one thing only, always have
  candidates state their findings in writing.`;
