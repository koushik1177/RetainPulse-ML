import nextConfig from "eslint-config-next";

const config = [
  {
    ignores: [".venv/**", ".next/**", "node_modules/**", "build/**", "out/**"],
  },
  ...nextConfig,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/exhaustive-deps": "warn",
      "react/no-unescaped-entities": "off",
      "import/no-anonymous-default-export": "off",
    },
  },
];

export default config;
