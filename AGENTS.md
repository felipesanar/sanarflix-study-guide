# Architecture rules

- Keep accuracy fallback exclusive to the overview XLSX student sheet and fetch it through an authorized institution/semester-scoped RPC; accuracy must never replace TRI in student groups, trends, or proficiency summaries.