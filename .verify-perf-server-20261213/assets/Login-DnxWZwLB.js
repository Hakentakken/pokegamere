import { c as __toESM, n as require_react, t as require_jsx_runtime } from "./jsx-runtime-r3GV460C.js";
import { a as DUR, g as motion, i as supabase, o as EASE, r as useSeo } from "./seo-CAvn4BXd.js";
import { p as Atmosphere } from "../entry-server.js";
//#region src/pages/Login.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
var import_jsx_runtime = require_jsx_runtime();
function Login() {
	useSeo({
		title: "Admin Login",
		robots: "noindex, nofollow"
	});
	const [email, setEmail] = (0, import_react.useState)("");
	const [password, setPassword] = (0, import_react.useState)("");
	const [loading, setLoading] = (0, import_react.useState)(false);
	const handleLogin = async () => {
		if (!email || !password) {
			alert("Enter email and password");
			return;
		}
		setLoading(true);
		const { error } = await supabase.auth.signInWithPassword({
			email,
			password
		});
		setLoading(false);
		if (error) alert(error.message);
		else window.location.href = "/admin";
	};
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative flex min-h-[80svh] items-center justify-center overflow-hidden px-4 py-16",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Atmosphere, { tone: "hero" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(motion.div, {
			initial: {
				opacity: 0,
				y: 24,
				scale: .98
			},
			animate: {
				opacity: 1,
				y: 0,
				scale: 1
			},
			transition: {
				duration: DUR.section,
				ease: EASE.emphasis
			},
			className: "glass edge-lit relative w-full max-w-sm rounded-2xl p-7 shadow-panel",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
					className: "light-layer",
					"aria-hidden": "true"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative flex flex-col items-center text-center",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "h-12 w-12 overflow-hidden rounded-full border border-white/15 shadow-glow-sm",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("img", {
								src: "/logo.jpeg?v=2",
								alt: "",
								className: "h-full w-full object-cover"
							})
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "mt-4 font-display text-2xl font-bold text-white",
							children: "Admin Login"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-sm text-neutral-500",
							children: "Restricted area — authorized personnel only."
						})
					]
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "relative mt-6 space-y-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							htmlFor: "admin-email",
							className: "mb-1.5 block text-xs font-medium tracking-wider text-neutral-500 uppercase",
							children: "Email"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							id: "admin-email",
							type: "email",
							placeholder: "Email",
							value: email,
							onChange: (e) => setEmail(e.target.value),
							className: "input"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							htmlFor: "admin-password",
							className: "mb-1.5 block text-xs font-medium tracking-wider text-neutral-500 uppercase",
							children: "Password"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							id: "admin-password",
							type: "password",
							placeholder: "Password",
							value: password,
							onChange: (e) => setPassword(e.target.value),
							className: "input"
						})] }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							onClick: handleLogin,
							disabled: loading,
							className: "btn-hero w-full disabled:cursor-not-allowed disabled:opacity-60",
							children: loading ? "Logging in..." : "Login"
						})
					]
				})
			]
		})]
	});
}
//#endregion
export { Login as default };
