// Measurement ID is public (it ships in the page). Empty or malformed = no tag.
const RAW_GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";
export const GA_ID = /^G-[A-Z0-9]+$/i.test(RAW_GA_ID) ? RAW_GA_ID : "";
