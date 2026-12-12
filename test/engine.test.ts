import * as assert from 'assert';
import * as sinon from 'sinon';
import * as vscode from 'vscode';

import { ReviewEngine } from '../src/engine';
import { OllamaClient } from '../src/llm';
import * as rulesModule from '../src/rules';
import * as promptsModule from '../src/prompts';
import * as parserModule from '../src/parser';
import * as configModule from '../src/config';
import type { ReviewComment, ReviewSeverity } from '../src/types';

suite('ReviewEngine', () => {
  let sandbox: sinon.SinonSandbox;
  let ollamaClientStub: sinon.SinonStubbedInstance<OllamaClient>;
  let engine: ReviewEngine;
  let mockDocument: sinon.SinonStubbedInstance<vscode.TextDocument>;
  let loadRulesStub: sinon.SinonStub;
  let buildPromptStub: sinon.SinonStub;
  let parseOutputStub: sinon.SinonStub;
  let getConfigStub: sinon.SinonStub;

  setup(() => {
    sandbox = sinon.createSandbox();

    ollamaClientStub = sandbox.createStubInstance(OllamaClient);
    engine = new ReviewEngine(ollamaClientStub as unknown as OllamaClient);

    // Mock document
    mockDocument = {
      uri: { toString: () => 'file:///test/project/src/index.ts' } as vscode.Uri,
      getText: sandbox.stub().returns('function hello() {\n  console.log("world");\n}'),
      languageId: 'typescript',
      lineCount: 3,
      lineAt: sandbox.stub().callsFake((line: number) => ({
        text: '  console.log("world");',
        range: new vscode.Range(line, 0, line, 24),
      })),
      isClosed: false,
    } as unknown as sinon.SinonStubbedInstance<vscode.TextDocument>;

    // Stub external dependencies
    getConfigStub = sandbox.stub(configModule, 'getConfig').returns({
      model: 'llama3',
      rulesPath: '.localpr/rules.md',
      temperature: 0.2,
      maxTokens: 2048,
    });

    loadRulesStub = sandbox
      .stub(rulesModule, 'loadRules')
      .resolves('# Test Rules\n- Write clean code.\n- Avoid console.log in production.');

    buildPromptStub = sandbox
      .stub(promptsModule, 'buildReviewPrompt')
      .returns('MOCK_PROMPT');

    parseOutputStub = sandbox.stub(parserModule, 'parseReviewOutput');
    ollamaClientStub.generate.resolves('[{"line":2,"severity":"warning","message":"Avoid console.log","suggestion":"Use a logger instead."}]');
  });

  teardown(() => {
    sandbox.restore();
  });

  test('constructor requires OllamaClient', () => {
    assert.throws(
      () => new ReviewEngine(null as any),
      /OllamaClient is required/
    );
  });

  test('reviewDocument throws on missing or closed document', async () => {
    await assert.rejects(
      engine.reviewDocument(null as any),
      /document is required/
    );

    const closedDoc = { ...mockDocument, isClosed: true } as any;
    await assert.rejects(
      engine.reviewDocument(closedDoc),
      /Cannot review a closed document/
    );
  });

  test('orchestrates full review pipeline and injects custom rules (normal case)', async () => {
    const testComments: ReviewComment[] = [
      {
        line: 2,
        severity: 'warning',
        message: 'Avoid console.log in production',
        suggestion: 'Replace with a structured logger.',
        fix: 'logger.info("world");',
      },
    ];
    parseOutputStub.returns(testComments);

    const workspaceFolder = { uri: { fsPath: '/test/project' } } as vscode.WorkspaceFolder;
    sandbox.stub(vscode.workspace, 'getWorkspaceFolder').returns(workspaceFolder);

    const result = await engine.reviewDocument(mockDocument);

    // Assert rule loading
    assert.ok(loadRulesStub.calledOnce);
    assert.deepStrictEqual(loadRulesStub.firstCall.args[0], workspaceFolder.uri);

    // Assert prompt construction
    assert.ok(buildPromptStub.calledOnce);
    const promptArgs = buildPromptStub.firstCall.args;
    assert.strictEqual(promptArgs[0], mockDocument.getText());
    assert.strictEqual(promptArgs[1], 'typescript');
    assert.ok(promptArgs[2].includes('Test Rules'));
    assert.strictEqual(promptArgs[3], false); // isDiff

    // Assert LLM call used correct config
    assert.ok(ollamaClientStub.generate.calledOnce);
    const generateArgs = ollamaClientStub.generate.firstCall.args;
    assert.strictEqual(generateArgs[1]?.model, 'llama3');
    assert.strictEqual(generateArgs[1]?.temperature, 0.2);

    // Assert parsing and result shape
    assert.ok(parseOutputStub.calledOnceWith('[{"line":2,"severity":"warning","message":"Avoid console.log","suggestion":"Use a structured logger."}]'));
    assert.strictEqual(result.comments.length, 1);
    assert.strictEqual(result.diagnostics.length, 1);
    assert.strictEqual(result.comments[0].severity, 'warning');
    assert.ok(result.comments[0].fix);
  });

  test('maps severity correctly to DiagnosticSeverity (4 test cases)', async () => {
    const testCases: Array<{ severity: ReviewSeverity; expected: vscode.DiagnosticSeverity }> = [
      { severity: 'error', expected: vscode.DiagnosticSeverity.Error },
      { severity: 'warning', expected: vscode.DiagnosticSeverity.Warning },
      { severity: 'info', expected: vscode.DiagnosticSeverity.Information },
      { severity: 'info' as ReviewSeverity, expected: vscode.DiagnosticSeverity.Information }, // default case
    ];

    for (const { severity, expected } of testCases) {
      parseOutputStub.returns([
        {
          line: 1,
          severity,
          message: `Test ${severity}`,
          suggestion: 'Improve this.',
        },
      ]);

      const result = await engine.reviewDocument(mockDocument);
      assert.strictEqual(result.diagnostics.length, 1);
      assert.strictEqual(result.diagnostics[0].severity, expected);
      assert.strictEqual(result.diagnostics[0].source, 'LocalPR');
    }
  });

  test('handles empty review results (no issues)', async () => {
    parseOutputStub.returns([]);

    const result = await engine.reviewDocument(mockDocument);

    assert.strictEqual(result.comments.length, 0);
    assert.strictEqual(result.diagnostics.length, 0);
  });

  test('clamps invalid line numbers and creates correct diagnostic ranges', async () => {
    parseOutputStub.returns([
      { line: 0, severity: 'info', message: 'Invalid line', suggestion: 'Fix line number' }, // below 1
      { line: 999, severity: 'warning', message: 'Out of range', suggestion: 'Fix range' }, // beyond file
    ]);

    const result = await engine.reviewDocument(mockDocument);

    assert.strictEqual(result.diagnostics.length, 2);

    // First diagnostic should be clamped to line 0
    assert.ok(result.diagnostics[0].range.start.line === 0);
    // Second should be clamped to last line (2)
    assert.ok(result.diagnostics[1].range.start.line === 2);

    // Range should cover full line
    const firstRange = result.diagnostics[0].range;
    assert.strictEqual(firstRange.start.character, 0);
    assert.strictEqual(firstRange.end.character, 24); // mocked line length
  });

  test('propagates LLM errors with helpful message', async () => {
    ollamaClientStub.generate.rejects(new Error('Connection refused to Ollama'));

    await assert.rejects(
      engine.reviewDocument(mockDocument),
      /Failed to obtain review from local model: Connection refused to Ollama/
    );
  });
});
