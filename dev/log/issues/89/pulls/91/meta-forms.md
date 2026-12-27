# Inspecting both Meta forms

The output pane opened on generalized Meta for the JavaScript to Python
Hello World example. The shared operation was `call print-line`. Switching
to specialized Meta showed `call console.log` on Source and `call print` on
Translation. Both forms included the selected side's concrete syntax.
Switching kept the execution output and elapsed time unchanged.

Playwright captured the Meta and Output panes at a 570 px viewport with
the plain editor. Compare the [original pane](meta-before.png), [generalized
view](meta-generalized.png) and [specialized view](meta-specialized.png).

The focused browser checks also covered missing operands, clearing the input,
switching to JavaScript execution, and a 360 px Hebrew interface. Fifty lines
of JavaScript output statements produced over 100,000 characters per Meta
form. The plain editor reuses unchanged highlighted lines when execution
updates. A new tree still requires rendering the full text.
