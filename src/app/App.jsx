import { useEffect, useRef, useState } from "react";
import { GoogleGenAI } from "@google/genai";

const STORAGE_KEY = "geminiApiKey";
const MODEL = "gemini-3.5-flash-lite";

function App() {
    const [apiKey, setApiKey] = useState(() => {
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
            return "";
        }
        return localStorage.getItem(STORAGE_KEY) || "";
    });
    const [showApiKey, setShowApiKey] = useState(false);
    const [error, setError] = useState("");
    const [isRunning, setIsRunning] = useState(false);
    const abortControllerRef = useRef(null);

    useEffect(() => {
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
            chrome.storage.local.get([STORAGE_KEY], (result) => {
                if (result?.[STORAGE_KEY]) {
                    setApiKey(result[STORAGE_KEY]);
                }
            });
        }
    }, []);

    function saveApiKey(value) {
        const trimmed = value.trim();
        if (typeof chrome !== "undefined" && chrome.storage?.local) {
            chrome.storage.local.set({ [STORAGE_KEY]: trimmed });
        } else {
            localStorage.setItem(STORAGE_KEY, trimmed);
        }
    }

    function handleApiKeyChange(e) {
        const value = e.target.value;
        setApiKey(value);
        if (error && value.trim()) {
            setError("");
        }
        saveApiKey(value);
    }

    async function ScanProblem(tabId) {
        const results = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                return [...document.querySelectorAll('tr')].map(
                    tr => {
                        const cells = [...tr.querySelectorAll('td')];

                        const data = {};
                        cells.map((td, index) => {
                            if (index == 0) {
                                data.name = td.getAttribute('value');
                                data.link = td.querySelector('a')?.getAttribute('href');
                            }
                            if (index == 5) {
                                data.status = td.getAttribute('value');
                            }
                        })
                        return data;
                    }
                )
            }
        });

        const rawRows = results[0].result;
        const unsolved = rawRows.filter(problem => {
            return problem.status === "false";
        });
        console.log(`ScanProblem: total rows=${rawRows.length}, unsolved=${unsolved.length}`);
        return unsolved;
    }

    async function EnterProblem(tabId, problem) {
        const tab = await chrome.tabs.get(tabId);
        const url = new URL(problem, tab.url).href;

        await chrome.scripting.executeScript({
            target: { tabId },
            world: "MAIN",
            args: [url],
            func: (url) => {
                window.location.replace(url);
            }
        });
    }

    async function EnterLink(tabId, link) {
        const tab = await chrome.tabs.get(tabId);
        const url = new URL(link, tab.url).href;

        await chrome.scripting.executeScript({
            target: { tabId },
            world: "MAIN",
            args: [url],
            func: (url) => {
                window.location.href = url;
            }
        });
    }

    async function ScanStatement(tabId) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                return [...document.querySelectorAll('[id^="rdw-wrapper-"]')].map(
                    element => ({
                        id: element.id,
                        html: element.outerHTML
                    })
                )
            }
        });
        return result[0].result[0].html;
    }

    async function ScanSubmission(tabId) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                return [...document.querySelectorAll('a')]
                    .filter(link => {
                        const url = new URL(link.href);

                        return link.parentElement?.tagName === "TD" &&
                            url.hostname === "hustack.soict.ai" &&
                            /^\/programming-contest\/contest-problem-submission-detail\/[^/]+\/?$/.test(url.pathname);
                    })
                    .map(link => ({
                        name: link.innerText,
                        href: link.href
                    }));
            }
        });

        return result[0].result[0];
    }

    async function EnterSubmission(tabId, submission) {
        await chrome.scripting.executeScript({
            target: { tabId },
            world: "MAIN",
            args: [submission.href],
            func: (url) => {
                window.location.replace(url);
            }
        });
    }

    async function ScanTest(tabId) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                return [...document.querySelectorAll('button[aria-label="Xem chi tiết"]')].map(
                    (element, index) => ({
                        index: index,
                    })
                );
            }
        });
        return result[0].result;
    }

    async function OpenTest(tabId, index) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            args: [index],
            func: (index) => {
                const buttons = document.querySelectorAll(
                    'button[aria-label="Xem chi tiết"]'
                );

                if (!buttons[index]) return false;

                buttons[index].click();
                return true;
            }
        });

        console.log(result[0].result);
    }

    function GetValue(label) {
        const heading = [...document.querySelectorAll("h6")]
            .find(el => el.innerText.trim() === label);

        if (!heading) return null;

        return heading.nextElementSibling
            ?.querySelector("code")
            ?.textContent.trim() ?? null;
    }

    async function GetTest(tabId) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                function GetValue(label) {
                    const heading = [...document.querySelectorAll("h6")]
                        .find(el => el.innerText.trim() === label);

                    return heading?.nextElementSibling
                        ?.querySelector("code")
                        ?.textContent.trim() ?? null;
                }

                return {
                    input: GetValue("Đầu vào"),
                    ExpectedOutput: GetValue("Đầu ra đúng"),
                    ProgramOutput: GetValue("Đầu ra chương trình")
                };
            }
        });
        return result[0].result;
    }

    async function GetSourceCode(tabId) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                const buttons = document.querySelectorAll(
                    'button[aria-label="Mã nguồn"]'
                );

                buttons.forEach(button => button.click());

                return [...document.querySelectorAll("span[style*='overflow-x: auto']")]
                    .map(container => {
                        const codes = [...container.querySelectorAll(":scope > code")];

                        return codes.find(code =>
                            !code.querySelector(".react-syntax-highlighter-line-number")
                        )?.textContent ?? "";
                    });
            }
        });

        // console.log(result[0].res/ult);
        return result[0].result[0];
    }

    const testCode = `#include <bits/stdc++.h>
using namespace std;

int main() {
    cout << "Hello KezzyBlue!";
    return 0;
}
`;


    async function PasteCode(tabId, sourceCode) {
        const results = await chrome.scripting.executeScript({
            target: { tabId },
            world: "MAIN",
            args: [sourceCode],
            func: (code) => {
                const editorElement = document.querySelector("#ace-editor");

                if (!editorElement || !window.ace) {
                    return "Không tìm thấy Ace Editor";
                }

                const instance = window.ace.edit(editorElement);

                instance.setValue(code, -1);

                return {
                    success: true,
                    value: instance.getValue()
                };
            }
        });

        console.log(results[0].result);
    }

    async function Submit(tabId) {
        const result = await chrome.scripting.executeScript({
            target: { tabId },
            func: () => {
                const buttons = [...document.querySelectorAll("button")].filter(
                    btn => btn.textContent.trim() === "Nộp"
                );

                buttons.forEach((btn, index) => {
                    btn.click();
                    console.log(`Button ${index}:`, btn);
                    console.log("HTML:", btn.outerHTML);
                });
            }
        });

        console.log(result[0].result);
    }

    async function AskGemini(problem, key) {
        const ai = new GoogleGenAI({
            apiKey: key
        });
        const prompt = `
            You are a Master competitive programming student.

            Your task is to solve the given programming problem using the C programming language.

            STRICT REQUIREMENTS:

            1. Programming language:
            - Use C, not C++.
            - Use standard C libraries such as stdio.h, stdlib.h, string.h, math.h.
            - Do not use C++ features such as cin, cout, vector, string, class, namespace or STL.

            2. Coding style:
            - Write code like a beginner university student.
            - Use simple and straightforward logic.
            - Prefer basic loops, arrays, functions and conditional statements.
            - Avoid overly sophisticated algorithms or unnecessary abstractions.
            - Use simple variable names such as n, m, i, j, k, a, b, sum, ans, cnt.
            - Avoid excessively descriptive or professional naming conventions.
            - Keep functions and code structure simple.

            3. Code formatting:
            - Use consistent indentation (4 spaces).
            - Put opening braces on the same line.
            - Keep formatting simple and readable.
            - Avoid excessive comments.
            - Do not over-engineer the solution.

            4. Problem solving:
            - Understand the constraints before choosing an algorithm.
            - Ensure the algorithm is correct and handles edge cases.
            - Consider time and memory complexity.
            - Use appropriate integer types to avoid overflow.
            
            Solve this problem:
            ${problem.statement}
            
            Test case:
            ${JSON.stringify(problem.testCase, null, 4)}
            
            Our last source code:
            ${problem.myCode}

            get back to me with just the source code of the answer, no comment, no format like ${"```cpp"}, just source code
        `;

        // console.log(prompt);
        const response = await ai.models.generateContent({
            model: MODEL,
            contents: prompt
        });

        return response.text;
    }

    function throwIfAborted(signal) {
        if (signal?.aborted) {
            throw new DOMException("Stopped by user", "AbortError");
        }
    }

    function sleep(ms, signal) {
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                reject(new DOMException("Stopped by user", "AbortError"));
                return;
            }

            const timer = setTimeout(() => {
                signal?.removeEventListener("abort", onAbort);
                resolve();
            }, ms);

            function onAbort() {
                clearTimeout(timer);
                reject(new DOMException("Stopped by user", "AbortError"));
            }

            signal?.addEventListener("abort", onAbort, { once: true });
        });
    }

    function WaitForPageLoad(tabId, timeout = 20000, signal, expectedPathname = null) {
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                reject(new DOMException("Stopped by user", "AbortError"));
                return;
            }

            const timer = setTimeout(() => {
                cleanup();
                reject(new Error("Page load timeout"));
            }, timeout);

            function cleanup() {
                clearTimeout(timer);
                chrome.tabs.onUpdated.removeListener(listener);
                signal?.removeEventListener("abort", onAbort);
            }

            function onAbort() {
                cleanup();
                reject(new DOMException("Stopped by user", "AbortError"));
            }

            function listener(updatedTabId, changeInfo, updatedTab) {
                if (
                    updatedTabId === tabId &&
                    changeInfo.status === "complete"
                ) {
                    if (expectedPathname) {
                        try {
                            const currentPath = new URL(updatedTab?.url || "").pathname;
                            if (currentPath !== expectedPathname) return;
                        } catch {
                            return;
                        }
                    }
                    cleanup();
                    resolve();
                }
            }

            signal?.addEventListener("abort", onAbort, { once: true });
            chrome.tabs.onUpdated.addListener(listener);
        });
    }
    async function WaitForCondition(tabId, func, { timeout = 15000, interval = 300, world = "ISOLATED", signal, errorMessage = "Wait timeout", throwOnTimeout = true } = {}) {
        const startTime = Date.now();

        while (Date.now() - startTime < timeout) {
            throwIfAborted(signal);

            const [result] = await chrome.scripting.executeScript({
                target: { tabId },
                world,
                func
            });

            if (result?.result) return true;

            await sleep(interval, signal);
        }

        if (throwOnTimeout) {
            throw new Error(errorMessage);
        }
        return false;
    }

    async function WaitForStatement(tabId, timeout = 15000, signal) {
        return WaitForCondition(
            tabId,
            () => {
                const element = document.querySelector('[id^="rdw-wrapper-"]');
                return !!element && element.innerText.trim().length > 0;
            },
            { timeout, signal, errorMessage: "Statement render timeout" }
        );
    }

    async function WaitForProblemTable(tabId, timeout = 15000, signal) {
        return WaitForCondition(
            tabId,
            () => [...document.querySelectorAll("tr")].some(tr => {
                const cells = tr.querySelectorAll("td");
                return cells.length >= 6 &&
                    !!cells[0].querySelector("a") &&
                    cells[5].hasAttribute("value");
            }),
            { timeout, signal, errorMessage: "Problem list render timeout", throwOnTimeout: false }
        );
    }

    async function WaitForSubmissionPage(tabId, timeout = 15000, signal) {
        return WaitForCondition(
            tabId,
            () => (
                document.querySelectorAll('button[aria-label="Xem chi tiết"]').length > 0 ||
                document.querySelectorAll('button[aria-label="Mã nguồn"]').length > 0
            ),
            { timeout, signal, errorMessage: "Submission page render timeout", throwOnTimeout: false }
        );
    }

    async function WaitForTestDetail(tabId, timeout = 5000, signal) {
        return WaitForCondition(
            tabId,
            () => [...document.querySelectorAll("h6")].some(el => el.innerText.trim() === "Đầu vào"),
            { timeout, interval: 150, signal, errorMessage: "Test detail render timeout", throwOnTimeout: false }
        );
    }

    async function WaitForEditor(tabId, timeout = 15000, signal) {
        return WaitForCondition(
            tabId,
            () => !!document.querySelector("#ace-editor") && !!window.ace,
            { timeout, world: "MAIN", signal, errorMessage: "Ace Editor render timeout" }
        );
    }

    async function WaitForSubmitButton(tabId, timeout = 15000, signal) {
        return WaitForCondition(
            tabId,
            () => [...document.querySelectorAll("button")].some(
                btn => btn.textContent.trim() === "Nộp" && !btn.disabled
            ),
            { timeout, signal, errorMessage: "Submit button render timeout" }
        );
    }

    function stop() {
        abortControllerRef.current?.abort();
    }

    async function start() {
        const trimmedKey = apiKey.trim();
        if (!trimmedKey) {
            setError("Vui lòng nhập Gemini API Key");
            return;
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const { signal } = controller;

        setError("");
        setIsRunning(true);
        saveApiKey(trimmedKey);

        try {
            const [tab] = await chrome.tabs.query({
                active: true,
                currentWindow: true
            });

            if (!tab?.id) {
                throw new Error("Không tìm thấy tab đang mở");
            }

            const tabId = tab.id;
            const contest = tab.url;
            console.log(contest);
            while (true) {
                throwIfAborted(signal);
                await WaitForProblemTable(tabId, 15000, signal);
                const problemList = await ScanProblem(tabId);
                console.log(contest);
                console.log(problemList);
                if (problemList.length == 0) break;
                for (let i = 0; i < problemList.length; i++) {
                    throwIfAborted(signal);
                    const problem = problemList[i];

                    if (!problem.link) continue;

                    console.log(`Loading ${i + 1}/${problemList.length}`);

                    try {
                        const problemPathname = new URL(problem.link, contest).pathname;
                        const loadPromise = WaitForPageLoad(tabId, 20000, signal, problemPathname);

                        await EnterProblem(tabId, problem.link);

                        await loadPromise;
                        await WaitForStatement(tabId, 15000, signal);

                        const statement = await ScanStatement(tabId);
                        throwIfAborted(signal);

                        const submissions = await ScanSubmission(tabId);
                        let testCase = [], myCode = null;

                        if (submissions) {
                            const subPathname = new URL(submissions.href, contest).pathname;
                            const subLoadPromise = WaitForPageLoad(tabId, 20000, signal, subPathname);
                            await EnterSubmission(tabId, submissions);
                            await subLoadPromise;
                            await WaitForSubmissionPage(tabId, 15000, signal);

                            const tests = await ScanTest(tabId);

                            for (let j = 0; j < tests.length; j++) {
                                throwIfAborted(signal);
                                await OpenTest(tabId, j);
                                await WaitForTestDetail(tabId, 5000, signal);
                                const test = await GetTest(tabId);
                                testCase.push(test);
                            }
                            myCode = await GetSourceCode(tabId);
                        }

                        // console.log(testCase);
                        const data = {
                            statement: statement,
                            testCase: testCase,
                            myCode: myCode
                        }

                        // console.log(data);

                        throwIfAborted(signal);
                        const response = await AskGemini(data, trimmedKey);
                        throwIfAborted(signal);
                        console.log(response);

                        const submitLoadPromise = WaitForPageLoad(tabId, 20000, signal, problemPathname);
                        await EnterProblem(tabId, problem.link);
                        await submitLoadPromise;
                        await WaitForEditor(tabId, 15000, signal);
                        await PasteCode(tabId, response);
                        await WaitForSubmitButton(tabId, 15000, signal);
                        await Submit(tabId);

                        await sleep(2000, signal);



                    } catch (error) {
                        if (error?.name === "AbortError") {
                            throw error;
                        }
                        console.error(`Problem ${i + 1} failed:`, error);
                        break;
                    }
                }
                throwIfAborted(signal);
                const contestPathname = new URL(contest).pathname;
                const loadPromise = WaitForPageLoad(tabId, 20000, signal, contestPathname);
                await EnterLink(tabId, contest);
                await loadPromise;
                await WaitForProblemTable(tabId, 15000, signal);
            }

        } catch (error) {
            if (error?.name === "AbortError") {
                console.log("Stopped by user");
            } else {
                console.error("START ERROR:", error);
                setError(error?.message || "Đã xảy ra lỗi khi chạy");
            }
        } finally {
            abortControllerRef.current = null;
            setIsRunning(false);
            console.log("Done!");
        }
    }

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "12px" }}>
            <div style={{ display: "flex", gap: "6px" }}>
                <input
                    type={showApiKey ? "text" : "password"}
                    placeholder="Gemini API KEY"
                    value={apiKey}
                    onChange={handleApiKeyChange}
                    disabled={isRunning}
                    style={{ flex: 1, padding: "6px 8px" }}
                />
                <button
                    type="button"
                    onClick={() => setShowApiKey((prev) => !prev)}
                    disabled={isRunning}
                >
                    {showApiKey ? "Ẩn" : "Hiện"}
                </button>
            </div>
            {error && (
                <p style={{ color: "red", margin: 0, fontSize: "12px" }}>{error}</p>
            )}
            <div style={{ display: "flex", gap: "6px" }}>
                <button onClick={() => start()} disabled={isRunning} style={{ flex: 1 }}>
                    {isRunning ? "Đang chạy..." : "Let's go"}
                </button>
                <button type="button" onClick={stop} disabled={!isRunning}>
                    Stop
                </button>
            </div>
        </div>
    );
}


export default App;