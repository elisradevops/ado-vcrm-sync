// The guide's topics (DEC-094, mockup M09 direction B), by screen. Written from what the product does; keep them in
// step with it. Info marks open a topic by its id.
import type { ReactNode } from 'react';
import { StatusPill } from '../workspace/marks';

export interface Topic { id: string; title: string; body: ReactNode }
export type HelpScreen = 'setup' | 'results';

export const TOPICS: Record<HelpScreen, Topic[]> = {
  setup: [
    { id: 'what', title: 'What VCRM Sync does', body: <><p>It compares the requirements in a customer VCRM with the work items a TFS query returns, matched on the Customer ID.</p><p>You see what matches, what differs and what is only on one side. TFS changes only when you choose Update and confirm.</p></> },
    { id: 'query', title: 'The TFS query', body: <><p>Pick any saved query: flat, tree or direct links. The work items it returns are compared, and <b>its columns are the fields compared</b>. To compare another field, add it as a column to the query in Azure DevOps, then read the query again.</p><p>The field that holds the Customer ID is found by itself. If the project uses another one, change it under Query details.</p></> },
    { id: 'file', title: 'The customer file', body: <><p>An Excel workbook (.xlsx, .xls) or a CSV, uploaded or picked from SharePoint or OneDrive. It is read in this browser.</p><p>Hidden rows are compared. A formula with no saved value is not; File details lists both.</p></> },
    { id: 'ai', title: 'How AI helps, and what it sees', body: <><p>When a file has a layout this project has not seen, AI reads it: which row holds the headers, which column is the Customer ID, and which column goes with which TFS field.</p><p><b>AI gets the rows down to 10 below the header</b> (long cells cut short), counts per column, and the names of the query's fields. They go with your own Open WebUI key to the model you chose. The rest of the file stays in this browser.</p><p>The app checks AI's answer against the whole sheet and drops what does not hold. Each pair it made is marked <span className="src-tag ai">AI</span>, with its reason, and you check them before you compare. A layout that was saved before is used as saved, without AI.</p><p>The model and the key are in AI settings: the AI button at the top.</p></> },
    { id: 'pairs', title: 'Column pairs', body: <><p>Each column of the file is compared with one TFS field, or not at all. "Paired by" says where a pair came from: <span className="src-tag ai">AI</span>, <b>Saved</b> (this project's setup), <b>Name</b> (the header is the field's name) or <b>You</b>.</p><p>Change any pair under "Review every column and the header row".</p></> },
    { id: 'codes', title: 'Customer codes and the dictionary', body: <><p>Customers write codes such as A, T or QT where TFS has Analysis, Test or Qualification. The dictionary pairs each code with a TFS value, per ADO project.</p><p>Likely pairs are suggested by <b>matching rules</b>, not AI: a code that starts a value, or whose letters appear in it in order. You accept them; nothing is applied by itself. A code left without a pair makes its rows exceptions.</p></> },
    { id: 'saved', title: 'What is saved', body: <p>When you compare, the query, the column pairs, the value pairs and this file's layout are saved for the ADO project. The next file with the same layout opens ready to compare. Next time, <b>Continue</b> brings it back; <b>Start fresh</b> begins without it, and the project's dictionary still applies.</p> },
  ],
  results: [
    // VCD-08: the same status shapes and names as the summary, filters, ledger and details.
    { id: 'status', title: 'What each status means', body: (
      <dl className="help-dl">
        <dt><StatusPill status="matches" /></dt><dd>On both sides, every compared field the same.</dd>
        <dt><StatusPill status="differs" /></dt><dd>On both sides, at least one field different. The row names the fields.</dd>
        <dt><StatusPill status="customer" /></dt><dd>In the customer file, with no work item for its Customer ID in the selected query.</dd>
        <dt><StatusPill status="tfs" /></dt><dd>A work item in the query whose Customer ID is not in the file.</dd>
        <dt><StatusPill status="exception" /></dt><dd>Not compared cleanly: no Customer ID, several Customer IDs in one row, a Customer ID used twice, a value the dictionary does not cover, a cell not read yet, or several values in a one-value field.</dd>
      </dl>
    ) },
    { id: 'counts', title: 'Why the numbers differ', body: <><p><b>Customer file</b> counts the requirement rows below the header; title rows and empty rows are not counted, so it can be lower than the rows on the sheet. <b>TFS query</b> counts the work items with a Customer ID; one without is named above the table and not compared.</p><p><b>All</b> counts each row of the table: requirements on both sides once, plus those on one side only, plus customer rows with no Customer ID.</p></> },
    { id: 'bar', title: 'The summary bar', body: <p>One segment per status, from the customer side on the left to the TFS side on the right; the status buttons under it name each one with its count, and pressing one shows only those rows (press it again to show all). Grey is the customer side, blue the TFS side, red Differs, amber Exception, green Matches.</p> },
    { id: 'details', title: 'The details panel', body: <p>Select a row to see its fields side by side. In a changed text, words only in the customer file are marked red on the Customer side, and words only in TFS green on the TFS side. A value with no pair in the dictionary can be paired from here; the comparison then runs again.</p> },
    { id: 'window', title: 'The details window', body: <><p>The expand button in the details panel (or a double-click on a row, or <b>E</b> on it) opens the same requirement in a window with room to compare. Fields are listed on the left, differences first; the one you pick is shown with the Customer file on the left and TFS on the right, line by line, with the changed words marked.</p><p>A line that differs only by a comparison rule (capitals, spaces, formatting) is marked <b>≈</b> and is not a difference. <b>N</b> and <b>P</b> jump to the next and previous difference; <b>[</b> and <b>]</b> step to the previous and next requirement in the list. Identical lines fold away; <b>Show hidden characters</b> makes spaces and line ends visible. The window has the same update actions as the panel, and Esc closes it.</p></> },
    { id: 'field', title: 'Changed field', body: <p>Shows only the rows where the chosen field differs, for example only Test Phase changes. Export then writes just those rows.</p> },
    { id: 'next', title: 'The next revision, and out-of-date results', body: <><p><b>New comparison</b> keeps the query, the column pairs and the dictionary, and asks for the next customer file. Choosing it replaces these results.</p><p><b>Change setup</b> corrects this comparison. Once the setup changes, the results are marked <b>out of date</b> until you compare again, and TFS can't be updated from them.</p></> },
    { id: 'update', title: 'Updating TFS', body: <p>From a Differs row's details, tick the fields to take from the customer file and choose Update, or update all Differs at once. You confirm first. Each write checks the work item has not changed since you compared, and adds a history note naming the file.</p> },
    { id: 'export', title: 'Export to Excel', body: <p>Writes the rows shown (all, or the filtered ones) to a workbook with four sheets: Summary, Differences, One side only and Exceptions.</p> },
  ],
};
