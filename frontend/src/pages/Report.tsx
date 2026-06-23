import { useEffect } from "react";
import * as echarts from "echarts";
import request from "../api/request";
import { Button } from "antd";

export default function Report() {
  useEffect(() => {
    loadChart();
  }, []);

  const loadChart = async () => {
    const res = await request.get("/report/stock-summary");

    // 商品管理页面里的所有商品都显示在横坐标上
    const list = res.data || [];

    const names = list.map((item: any) => item.item_name || "");

    const currentStocks = list.map((item: any) =>
      Number(item.current_stock || 0)
    );

    const safetyStocks = list.map((item: any) =>
      Number(item.safety_stock || 0)
    );

    const chartDom = document.getElementById("chart") as HTMLDivElement;

    if (!chartDom) {
      return;
    }

    const chart = echarts.init(chartDom);

    chart.setOption({
      title: {
        text: "库存现况",
        left: "center",
        top: 8,
        textStyle: {
          color: "#111",
          fontSize: 18,
          fontWeight: 600,
        },
      },

      tooltip: {
        trigger: "axis",
        backgroundColor: "#111",
        borderColor: "#111",
        textStyle: {
          color: "#fff",
        },
        axisPointer: {
          type: "shadow",
          shadowStyle: {
            color: "rgba(0, 0, 0, 0.04)",
          },
        },
      },

      legend: {
        data: ["当前库存", "安全库存"],
        bottom: 0,
        icon: "circle",
        itemWidth: 8,
        itemHeight: 8,
        textStyle: {
          color: "#666",
        },
      },

      grid: {
        left: 40,
        right: 24,
        top: 70,
        bottom: 70,
        containLabel: true,
      },

      xAxis: {
        type: "category",
        data: names,
        axisLabel: {
          interval: 0,
          rotate: names.length > 6 ? 30 : 0,
          color: "#666",
        },
        axisLine: {
          lineStyle: {
            color: "#e5e5e5",
          },
        },
        axisTick: {
          show: false,
        },
      },

      yAxis: {
        type: "value",
        min: 0,

        // 纵坐标只显示整数
        minInterval: 1,

        // 自动适配纵坐标
        max: function (value: any) {
          return Math.ceil(value.max * 1.2);
        },
        axisLabel: {
          color: "#666",
        },
        splitLine: {
          lineStyle: {
            color: "#f0f0f0",
          },
        },
      },

      series: [
        {
          name: "当前库存",
          type: "bar",
          data: currentStocks,
          barWidth: 22,
          itemStyle: {
            color: "#1677ff",
            borderRadius: [6, 6, 0, 0],
          },
          label: {
            show: true,
            position: "top",
            color: "#111",
          },
        },
        {
          name: "安全库存",
          type: "bar",
          data: safetyStocks,
          barWidth: 22,
          itemStyle: {
            color: "#52c41a",
            borderRadius: [6, 6, 0, 0],
          },
          label: {
            show: true,
            position: "top",
            color: "#111",
          },
        },
      ],
    });
  };

  const download = () => {
    window.open("/report/export/stock-summary");
  };

  return (
    <>
      <div
        id="chart"
        style={{
          width: "100%",
          height: 500,
        }}
      />

      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          marginTop: 16,
        }}
      >
        <Button
          onClick={download}
          style={{
            height: 36,
            borderRadius: 6,
            borderColor: "#7c3aed",
            background: "#7c3aed",
            color: "#fff",
            fontWeight: 500,
          }}
        >
          Excel导出
        </Button>
      </div>
    </>
  );
}