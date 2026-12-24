// Ported from Valkyrie (Apache-2.0), modified: unity/Assets/UnitTests/Editor/VarTestsTests.cs
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ValkyrieDebug,
  VarOperation,
  VarTests,
  VarTestsComponent,
  VarTestsLogicalOperator,
  VarTestsParenthesis,
} from '../src/index.ts';

/**
 * Unit tests for VarTests, VarTestsLogicalOperator, VarTestsParenthesis, and VarOperation classes.
 * Tests cover parsing, parenthesis matching, movement operations, and component management.
 */
describe('VarTestsTests', () => {
  beforeEach(() => {
    // Disable ValkyrieDebug to prevent Unity logging during tests
    ValkyrieDebug.enabled = false;
  });

  afterEach(() => {
    ValkyrieDebug.enabled = true;
  });

  // VarTests Constructor Tests

  it('Constructor_Default_CreatesEmptyComponentsList', () => {
    const varTests = new VarTests();
    expect(varTests.varTestsComponents).not.toBeNullable();
    expect(varTests.varTestsComponents.length).toBe(0);
  });

  it('Constructor_WithList_AssignsComponentsList', () => {
    const components: VarTestsComponent[] = [new VarOperation('x,==,5')];
    const varTests = new VarTests(components);
    expect(varTests.varTestsComponents).toBe(components);
    expect(varTests.varTestsComponents.length).toBe(1);
  });

  // VarTests.Add Tests

  it('Add_StringWithVarOperation_ParsesAndAddsComponent', () => {
    const varTests = new VarTests();
    varTests.add('VarOperation:x,==,5');
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarOperation');
  });

  it('Add_StringWithLogicalOperator_ParsesAndAddsComponent', () => {
    const varTests = new VarTests();
    varTests.add('VarTestsLogicalOperator:AND');
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarTestsLogicalOperator');
  });

  it('Add_StringWithParenthesis_ParsesAndAddsComponent', () => {
    const varTests = new VarTests();
    varTests.add('VarTestsParenthesis:(');
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarTestsParenthesis');
  });

  it('Add_ParenthesisComponent_InsertsAtBeginning', () => {
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    const parenthesis = new VarTestsParenthesis('(');
    varTests.add(parenthesis);
    expect(varTests.varTestsComponents.length).toBe(2);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarTestsParenthesis');
  });

  it('Add_NonParenthesisComponent_AppendsToEnd', () => {
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    const operation = new VarOperation('x,==,5');
    varTests.add(operation);
    expect(varTests.varTestsComponents.length).toBe(2);
    expect(varTests.varTestsComponents[1].getClassVarTestsComponentType()).toBe('VarOperation');
  });

  // VarTests.FindClosingParenthesis Tests

  it('FindClosingParenthesis_SimpleCase_ReturnsCorrectIndex', () => {
    // ( x==5 )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findClosingParenthesis(0);
    expect(result).toBe(2);
  });

  it('FindClosingParenthesis_NestedParentheses_ReturnsOuterClosing', () => {
    // ( ( x==5 ) )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findClosingParenthesis(0);
    expect(result).toBe(4);
  });

  it('FindClosingParenthesis_InnerParentheses_ReturnsInnerClosing', () => {
    // ( ( x==5 ) )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findClosingParenthesis(1);
    expect(result).toBe(3);
  });

  it('FindClosingParenthesis_NoMatchingParenthesis_ReturnsMinusOne', () => {
    // ( x==5 - missing closing
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    const result = varTests.findClosingParenthesis(0);
    expect(result).toBe(-1);
  });

  // VarTests.FindOpeningParenthesis Tests

  it('FindOpeningParenthesis_SimpleCase_ReturnsCorrectIndex', () => {
    // ( x==5 )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findOpeningParenthesis(2);
    expect(result).toBe(0);
  });

  it('FindOpeningParenthesis_NestedParentheses_ReturnsOuterOpening', () => {
    // ( ( x==5 ) )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findOpeningParenthesis(4);
    expect(result).toBe(0);
  });

  it('FindOpeningParenthesis_InnerParentheses_ReturnsInnerOpening', () => {
    // ( ( x==5 ) )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findOpeningParenthesis(3);
    expect(result).toBe(1);
  });

  it('FindOpeningParenthesis_NoMatchingParenthesis_ReturnsMinusOne', () => {
    // x==5 ) - missing opening
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    const result = varTests.findOpeningParenthesis(1);
    expect(result).toBe(-1);
  });

  // VarTests.FindNextValidPosition Tests

  it('FindNextValidPosition_LogicalOperator_ReturnsMinusOne', () => {
    // x==5 AND y==3
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsLogicalOperator('AND'));
    varTests.varTestsComponents.push(new VarOperation('y,==,3'));
    // LogicalOperator cannot be moved
    const result = varTests.findNextValidPosition(1, true);
    expect(result).toBe(-1);
  });

  it('FindNextValidPosition_VarOperationUp_FindsNextVarOperation', () => {
    // x==5 AND y==3
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsLogicalOperator('AND'));
    varTests.varTestsComponents.push(new VarOperation('y,==,3'));
    // Move VarOperation at index 2 up
    const result = varTests.findNextValidPosition(2, true);
    expect(result).toBe(0);
  });

  it('FindNextValidPosition_VarOperationDown_FindsNextVarOperation', () => {
    // x==5 AND y==3
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsLogicalOperator('AND'));
    varTests.varTestsComponents.push(new VarOperation('y,==,3'));
    // Move VarOperation at index 0 down
    const result = varTests.findNextValidPosition(0, false);
    expect(result).toBe(2);
  });

  it('FindNextValidPosition_VarOperationNoTarget_ReturnsMinusOne', () => {
    // x==5 only
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    // No other VarOperation to swap with
    const result = varTests.findNextValidPosition(0, true);
    expect(result).toBe(-1);
  });

  // VarTests.Remove Tests

  it('Remove_SingleVarOperation_RemovesIt', () => {
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.remove(0);
    expect(varTests.varTestsComponents.length).toBe(0);
  });

  it('Remove_VarOperationWithPrecedingOperator_RemovesBoth', () => {
    // x==5 AND y==3
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsLogicalOperator('AND'));
    varTests.varTestsComponents.push(new VarOperation('y,==,3'));
    // Remove y==3 (index 2)
    varTests.remove(2);
    // Should remove AND and y==3
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarOperation');
  });

  it('Remove_VarOperationWithFollowingOperator_RemovesBoth', () => {
    // x==5 AND y==3
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsLogicalOperator('AND'));
    varTests.varTestsComponents.push(new VarOperation('y,==,3'));
    // Remove x==5 (index 0)
    varTests.remove(0);
    // Should remove x==5 and AND
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarOperation');
  });

  it('Remove_OpeningParenthesis_RemovesBoth', () => {
    // ( x==5 )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    // Remove opening parenthesis
    varTests.remove(0);
    // Both parentheses should be removed
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarOperation');
  });

  it('Remove_ClosingParenthesis_RemovesBoth', () => {
    // ( x==5 )
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarTestsParenthesis('('));
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsParenthesis(')'));
    // Remove closing parenthesis
    varTests.remove(2);
    // Both parentheses should be removed
    expect(varTests.varTestsComponents.length).toBe(1);
    expect(varTests.varTestsComponents[0].getClassVarTestsComponentType()).toBe('VarOperation');
  });

  // VarTests.ToString Tests

  it('ToString_EmptyList_ReturnsEmptyString', () => {
    const varTests = new VarTests();
    const result = varTests.toString();
    expect(result).toBe('');
  });

  it('ToString_WithComponents_ReturnsFormattedString', () => {
    const varTests = new VarTests();
    varTests.varTestsComponents.push(new VarOperation('x,==,5'));
    varTests.varTestsComponents.push(new VarTestsLogicalOperator('AND'));
    const result = varTests.toString();
    expect(result.includes('VarOperation:x,==,5')).toBe(true);
    expect(result.includes('VarTestsLogicalOperator:AND')).toBe(true);
  });

  // VarTestsLogicalOperator Tests

  it('VarTestsLogicalOperator_DefaultConstructor_SetsAND', () => {
    const op = new VarTestsLogicalOperator();
    expect(op.op).toBe('AND');
  });

  it('VarTestsLogicalOperator_ParameterizedConstructor_SetsValue', () => {
    const op = new VarTestsLogicalOperator('OR');
    expect(op.op).toBe('OR');
  });

  it('VarTestsLogicalOperator_NextLogicalOperator_TogglesANDtoOR', () => {
    const op = new VarTestsLogicalOperator('AND');
    op.nextLogicalOperator();
    expect(op.op).toBe('OR');
  });

  it('VarTestsLogicalOperator_NextLogicalOperator_TogglesORtoAND', () => {
    const op = new VarTestsLogicalOperator('OR');
    op.nextLogicalOperator();
    expect(op.op).toBe('AND');
  });

  it('VarTestsLogicalOperator_GetVarTestsComponentType_ReturnsCorrectType', () => {
    const result = VarTestsLogicalOperator.getVarTestsComponentType();
    expect(result).toBe('VarTestsLogicalOperator');
  });

  it('VarTestsLogicalOperator_ToString_ReturnsOperator', () => {
    const op = new VarTestsLogicalOperator('OR');
    const result = op.toString();
    expect(result).toBe('OR');
  });

  // VarTestsParenthesis Tests

  it('VarTestsParenthesis_ParameterizedConstructor_SetsValue', () => {
    const paren = new VarTestsParenthesis('(');
    expect(paren.parenthesis).toBe('(');
  });

  it('VarTestsParenthesis_GetVarTestsComponentType_ReturnsCorrectType', () => {
    const result = VarTestsParenthesis.getVarTestsComponentType();
    expect(result).toBe('VarTestsParenthesis');
  });

  it('VarTestsParenthesis_ToString_ReturnsParenthesis', () => {
    const paren = new VarTestsParenthesis(')');
    const result = paren.toString();
    expect(result).toBe(')');
  });

  // VarOperation Tests

  it('VarOperation_ParameterizedConstructor_ParsesCorrectly', () => {
    const op = new VarOperation('health,>=,10');
    expect(op.var).toBe('health');
    expect(op.operation).toBe('>=');
    expect(op.value).toBe('10');
  });

  it('VarOperation_GetVarTestsComponentType_ReturnsCorrectType', () => {
    const result = VarOperation.getVarTestsComponentType();
    expect(result).toBe('VarOperation');
  });

  it('VarOperation_ToString_ReturnsFormattedString', () => {
    const op = new VarOperation('health,>=,10');
    const result = op.toString();
    expect(result).toBe('health,>=,10');
  });

  it('VarOperation_UpdateVarName_ConvertsFireVariable', () => {
    // #fire should be converted to $fire
    const op = new VarOperation('#fire,==,1');
    expect(op.var).toBe('$fire');
  });

  it('VarOperation_UpdateVarName_ConvertsFireInValue', () => {
    // #fire in value should also be converted
    const op = new VarOperation('x,==,#fire');
    expect(op.value).toBe('$fire');
  });

  // Additional VarTests coverage (merged from QuestCoreTests)

  it('cycles VarTestsLogicalOperator between AND and OR', () => {
    const lo = new VarTestsLogicalOperator();
    const first = lo.toString();
    lo.nextLogicalOperator();
    const second = lo.toString();
    lo.nextLogicalOperator();
    expect([first, second, lo.toString()]).toEqual(['AND', 'OR', 'AND']);
  });

  it('parses incomplete VarOperation and normalizes #fire to $fire', () => {
    const badOp = new VarOperation('onlyone');
    const fireOp = new VarOperation('#fire,=,1');
    expect({
      badVar: badOp.var,
      badOp: badOp.operation,
      fireVar: fireOp.var,
    }).toEqual({ badVar: 'onlyone', badOp: '', fireVar: '$fire' });
  });

  it('finds matching opening and closing parentheses including nested and unclosed cases', () => {
    const vt = new VarTests();
    vt.add(new VarOperation('a,==,1'));
    vt.add(new VarTestsLogicalOperator('AND'));
    vt.add(new VarOperation('b,==,2'));
    vt.add(new VarTestsParenthesis('('));
    vt.varTestsComponents.push(new VarTestsParenthesis(')'));

    const nested = new VarTests();
    nested.add('VarTestsParenthesis:(');
    nested.add('VarTestsParenthesis:(');
    nested.add('VarOperation:x,==,1');
    nested.add('VarTestsParenthesis:)');

    expect({
      closeNeg: vt.findClosingParenthesis(-1),
      close0: vt.findClosingParenthesis(0),
      openOob: vt.findOpeningParenthesis(99),
      open4: vt.findOpeningParenthesis(4),
      nestedUnclosed: nested.findClosingParenthesis(0),
      nestedOpen3: nested.findOpeningParenthesis(3),
      nestedOpen0: nested.findOpeningParenthesis(0),
    }).toEqual({
      closeNeg: -1,
      close0: 4,
      openOob: -1,
      open4: 0,
      nestedUnclosed: -1,
      nestedOpen3: 1,
      nestedOpen0: -1,
    });
  });

  it('moves operations and parentheses up and down in VarTests', () => {
    const mv = new VarTests();
    mv.add('VarTestsParenthesis:(');
    mv.add('VarOperation:a,==,1');
    mv.add('VarTestsLogicalOperator:AND');
    mv.add('VarOperation:b,==,2');
    mv.add('VarTestsParenthesis:)');
    mv.add('VarTestsLogicalOperator:OR');
    mv.add('VarOperation:c,==,3');

    const opPos = mv.findNextValidPosition(2, true);
    mv.moveComponent(1, false);
    const afterDown = mv.varTestsComponents[3]!.toString();
    mv.moveComponent(3, true);
    const afterUp = mv.varTestsComponents[1]!.toString();
    mv.moveComponent(4, false);
    const parenDown = mv.varTestsComponents[6]!.toString();
    mv.moveComponent(6, true);
    mv.moveComponent(0, false);
    mv.moveComponent(2, true);

    expect({ opPos, afterDown, afterUp, parenDown, serialized: mv.toString() }).toEqual({
      opPos: -1,
      afterDown: 'a,==,1',
      afterUp: 'a,==,1',
      parenDown: ')',
      serialized: expect.stringContaining('VarTestsParenthesis:('),
    });
  });

  it('removes parentheses pairs, logical operators, and single operations', () => {
    const rm = new VarTests();
    rm.add('VarTestsParenthesis:(');
    rm.add('VarOperation:a,==,1');
    rm.add('VarTestsParenthesis:)');
    rm.remove(1);

    const rmPair = new VarTests();
    rmPair.add('VarTestsParenthesis:(');
    rmPair.add('VarOperation:a,==,1');
    rmPair.add('VarTestsParenthesis:)');
    rmPair.remove(2);
    const pairMid = rmPair.varTestsComponents.length;
    rmPair.remove(0);

    const rmOps = new VarTests();
    rmOps.add('VarOperation:a,==,1');
    rmOps.add('VarTestsLogicalOperator:AND');
    rmOps.add('VarOperation:b,==,2');
    rmOps.add('VarTestsLogicalOperator:OR');
    rmOps.add('VarOperation:c,==,3');
    rmOps.remove(4);
    const opsMid = rmOps.varTestsComponents.length;
    rmOps.remove(0);

    expect({
      rmLen: rm.varTestsComponents.length,
      pairMid,
      pairEnd: rmPair.varTestsComponents.length,
      opsMid,
      opsEnd: rmOps.varTestsComponents.length,
    }).toEqual({ rmLen: 0, pairMid: 1, pairEnd: 0, opsMid: 3, opsEnd: 1 });
  });

  it('returns boundary positions in findNextValidPosition and removes "(" with matching ")"', () => {
    const vt = new VarTests();
    vt.add('VarTestsParenthesis:(');
    vt.add('VarOperation:aa,==,1');
    vt.add('VarTestsParenthesis:)');
    const positions = [
      vt.findNextValidPosition(0, true),
      vt.findNextValidPosition(2, false),
      vt.findNextValidPosition(1, true),
      vt.findNextValidPosition(1, false),
    ];
    vt.remove(0);
    expect({ positions, afterRemoveOpenParen: vt.varTestsComponents.length }).toEqual({
      positions: [0, 2, -1, -1],
      afterRemoveOpenParen: 1,
    });
  });
});
