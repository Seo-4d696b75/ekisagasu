import axios from "axios"
import MockAdapter from "axios-mock-adapter"
import { StationRepository } from "../../station/StationRepository"
import tree from "./tree-root.json"

describe("駅データのバージョン", () => {
  const mock = new MockAdapter(axios, { onNoMatch: "throwException" })
  const info = `${process.env.VITE_STATION_API_URL}/info`
  const baseURL = process.env.VITE_DATA_BASE_URL

  afterEach(() => mock.reset())
  afterAll(() => mock.restore())

  function mockData(url: string) {
    mock.onGet(`${url}/tree/root.json`).reply(200, tree)
    mock.onGet(`${url}/line.json`).reply(200, [])
  }

  test.each([20221030, 20251013])("初期化・segment取得・データセット切替で同じバージョンを使用する (%i)", async version => {
    mock.onGet(info).reply(200, { data_version: version })
    const url = `${baseURL}@v${version}`
    mockData(`${url}/out/main`)
    mockData(`${url}/out/extra`)
    mock.onGet(`${url}/src/prefecture.csv`).reply(200, "16,富山県")
    const node = tree.node_list.find(n => n.segment === "segment3")!
    mock.onGet(`${url}/out/main/tree/segment3.json`).reply(200, {
      name: "segment3",
      root: node.code,
      node_list: [{ ...node, segment: undefined, left: undefined, right: undefined }],
    })

    const repository = new StationRepository(vi.fn(), vi.fn())
    await repository.initialize("main")
    await repository.getTreeSegment("segment3")
    expect(repository.getStationImmediate(node.code).name).toBe(node.name)
    await repository.setData("extra")

    expect(repository.getPrefecture(16)).toBe("富山県")
    expect(mock.history.get.filter(req => req.url === info)).toHaveLength(1)
  })

  test.each(["timeout", "invalid"])("バージョンが取得できない場合は従来のURLを使用する (%s)", async reason => {
    if (reason === "timeout") mock.onGet(info).timeout()
    else mock.onGet(info).reply(200, { data_version: 0 })
    mockData(`${baseURL}/out/main`)

    const repository = new StationRepository(vi.fn(), vi.fn())
    await repository.setData("main")
    expect(repository.root?.code).toBe(tree.root)
  })
})
