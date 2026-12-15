[CmdletBinding(DefaultParameterSetName = 'Choose')]
param(
    [Parameter(Mandatory)][uint32]$AppPid,
    [Parameter(Mandatory, ParameterSetName = 'Choose')][string]$FilePath,
    [Parameter(Mandatory, ParameterSetName = 'Cancel')][switch]$Cancel
)

$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public static class PdfNekoTestPicker {
    delegate bool Visitor(IntPtr window, IntPtr state);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visitor visit, IntPtr state);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Visitor visit, IntPtr state);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetClassName(IntPtr window, StringBuilder text, int capacity);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "SendMessageW")]
    static extern IntPtr SetText(IntPtr window, uint message, IntPtr wParam, string text);
    [DllImport("user32.dll")]
    static extern bool PostMessage(IntPtr window, uint message, IntPtr wParam, IntPtr lParam);

    static string ClassName(IntPtr window) {
        var name = new StringBuilder(120);
        GetClassName(window, name, name.Capacity);
        return name.ToString();
    }

    // Scope interaction to the file dialog owned by the test's own PDFNeko process.
    public static void Choose(uint processId, string path) {
        for (var attempt = 0; attempt < 130; attempt++) {
            IntPtr dialog = IntPtr.Zero;
            EnumWindows((window, _) => {
                GetWindowThreadProcessId(window, out uint owner);
                if (owner != processId || !IsWindowVisible(window) || ClassName(window) != "#32770")
                    return true;
                dialog = window;
                return false;
            }, IntPtr.Zero);
            if (dialog != IntPtr.Zero && (String.IsNullOrEmpty(path) ? TryCancel(dialog) : TryChoose(dialog, path))) return;
            Thread.Sleep(100);
        }
        var controls = new StringBuilder();
        EnumWindows((window, _) => {
            GetWindowThreadProcessId(window, out uint owner);
            if (owner != processId || !IsWindowVisible(window)) return true;
            controls.Append(ClassName(window)).Append(':');
            EnumChildWindows(window, (child, _) => {
                if (IsWindowVisible(child)) controls.Append(' ').Append(ClassName(child)).Append('/').Append(GetDlgCtrlID(child));
                return true;
            }, IntPtr.Zero);
            return true;
        }, IntPtr.Zero);
        throw new InvalidOperationException("File dialog controls were unavailable for the test app. " + controls);
    }

    static bool TryCancel(IntPtr dialog) {
        IntPtr cancel = IntPtr.Zero;
        EnumChildWindows(dialog, (child, _) => {
            if (ClassName(child) != "Button" || GetDlgCtrlID(child) != 2) return true;
            cancel = child;
            return false;
        }, IntPtr.Zero);
        return cancel != IntPtr.Zero && PostMessage(cancel, 0x00F5, IntPtr.Zero, IntPtr.Zero);
    }

    static bool TryChoose(IntPtr dialog, string path) {
        IntPtr edit = IntPtr.Zero;
        IntPtr confirm = IntPtr.Zero;
        EnumChildWindows(dialog, (child, _) => {
            var kind = ClassName(child);
            var control = GetDlgCtrlID(child);
            if (kind == "Button" && control == 1) confirm = child;
            if (kind != "Edit") return true;
            if ((control == 1001 || control == 1152) && IsWindowVisible(child)) edit = child;
            for (var parent = GetParent(child); parent != IntPtr.Zero && parent != dialog;
                 parent = GetParent(parent)) {
                if (GetDlgCtrlID(parent) == 1148) {
                    edit = child;
                    break;
                }
            }
            return true;
        }, IntPtr.Zero);
        if (edit == IntPtr.Zero || confirm == IntPtr.Zero) return false;
        SetForegroundWindow(dialog);
        const uint setText = 0x000C;
        const uint click = 0x00F5;
        if (SetText(edit, setText, IntPtr.Zero, path) == IntPtr.Zero)
            throw new InvalidOperationException("The test file field rejected the path.");
        if (!PostMessage(confirm, click, IntPtr.Zero, IntPtr.Zero))
            throw new InvalidOperationException("The test could not confirm the file dialog.");
        return true;
    }
}
"@

if ($Cancel) {
    [PdfNekoTestPicker]::Choose($AppPid, $null)
    Write-Output 'Windows file dialog cancelled.'
} else {
    [PdfNekoTestPicker]::Choose($AppPid, $FilePath)
    Write-Output 'Windows file dialog selected the synthetic test path.'
}
