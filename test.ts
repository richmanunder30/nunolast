import fetch from "node-fetch";
async function test() {
  try {
     const url = encodeURIComponent('https://query1.finance.yahoo.com/v1/finance/search?q=apple');
     const r = await fetch('https://api.allorigins.win/get?url=' + url);
     const d = await r.json() as any;
     const parsed = JSON.parse(d.contents);
     console.log(parsed.quotes[0]);
  } catch (e) {
     console.error(e);
  }
}
test();
