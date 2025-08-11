// Test file 1
function testFunction1() {
    console.log('This is test function 1');
    const data = {
        id: 1,
        name: 'test1',
        description: 'This is a test description for item 1 with some meaningful content that should generate meaningful embeddings for performance testing'
    };
    return data;
}

class TestClass1 {
    constructor() {
        this.id = 1;
        this.name = 'TestClass1';
    }
    
    process() {
        console.log('Processing in TestClass1');
        return this.id * 2;
    }
}
