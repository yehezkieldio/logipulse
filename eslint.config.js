import nextVitals from "eslint-config-next/core-web-vitals.js";

export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "build/**",
      ".next/**",
      "coverage/**",
      "*.min.js"
    ]
  },
  nextVitals
];
