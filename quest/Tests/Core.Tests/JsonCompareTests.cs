// The comparer itself: one ulp, a wrong string or a missing key must fail; −0 against 0 and NaN against null must not.
using System;
using SkyRunner.Core;
using Xunit;

namespace SkyRunner.Core.Tests
{
    public class JsonCompareTests
    {
        [Fact]
        public void OneUlpIsADifference()
        {
            double x = 0.1, y = BitConverter.Int64BitsToDouble(BitConverter.DoubleToInt64Bits(x) + 1);
            Assert.Single(JsonCompare.Run(JsonNode.Arr(new[] { y, 2 }), Json.Parse("[0.1, 2]")).Diffs);
            Assert.Empty(JsonCompare.Run(JsonNode.Arr(new[] { x, 2 }), Json.Parse("[0.1, 2]")).Diffs);
        }

        [Fact]
        public void WhatJsonCannotTellApartIsEqual()
        {
            Assert.Empty(JsonCompare.Run(JsonNode.Arr(new[] { -0.0, double.NaN, double.PositiveInfinity }), Json.Parse("[0, null, null]")).Diffs);
        }

        [Fact]
        public void ShapeAndStringsCount()
        {
            Assert.NotEmpty(JsonCompare.Run(JsonNode.Obj().Add("a", 1), Json.Parse("{\"a\": 1, \"b\": 2}")).Diffs);
            Assert.NotEmpty(JsonCompare.Run(JsonNode.Arr(new double[] { 1, 2 }), Json.Parse("[1, 2, 3]")).Diffs);
            Assert.NotEmpty(JsonCompare.Run(JsonNode.Str("3b8afacf"), Json.Parse("\"3b8afacd\"")).Diffs);
            Assert.NotEmpty(JsonCompare.Run(JsonNode.Boolean(true), Json.Parse("false")).Diffs);
        }
    }
}
