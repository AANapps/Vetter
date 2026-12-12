import { describe, expect, it } from 'vitest';
import { focusOf } from './resultsReview';

describe('focusOf', () => {
  it('points spreadsheet checks at their cell', () => {
    expect(focusOf('sheet:B5', ['sheet'])).toEqual({ app: 'sheet', cell: 'B5' });
    expect(focusOf("sheet:SUM(Orders!$C$2:C9)", ['sheet'])).toEqual({ app: 'sheet', cell: 'Orders!C2' });
  });
  it('opens the email sent to someone', () => {
    expect(focusOf('mail:alex@co.com', ['mail'])).toEqual({ app: 'mail', mail: true, mailTo: 'alex@co.com' });
  });
  it('opens the app for app checks, and nothing for unknown ones', () => {
    expect(focusOf('ticket:T-1:status', ['helpdesk'])).toEqual({ app: 'helpdesk' });
    expect(focusOf('ticket:T-1:status', ['mail'])).toBeNull();
    expect(focusOf('state:x', ['mail'])).toBeNull();
  });
});
